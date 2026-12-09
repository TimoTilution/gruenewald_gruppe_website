import type {
  DocumentActionComponent,
  DocumentActionProps,
  DocumentActionsContext,
} from 'sanity'

type ReferenceValue = {_ref?: string}

type TeamMemberDocument = {
  _id: string
  name?: string
  company?: ReferenceValue
  department?: ReferenceValue
  groupDepartment?: string
  groupDepartmentRef?: ReferenceValue
  sortOrder?: number
  groupSortOrder?: number
}

type OrderedMember = TeamMemberDocument & {
  companyDepartmentKey?: string
  groupDepartmentKey?: string
}

const apiVersion = '2026-12-09'

function publishedId(documentId: string) {
  return documentId.replace(/^drafts\./, '')
}

function positivePosition(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
    ? value
    : fallback
}

function memberKey(name?: string) {
  return (name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function byCurrentPosition(field: 'sortOrder' | 'groupSortOrder') {
  return (left: OrderedMember, right: OrderedMember) => {
    const leftOrder = positivePosition(left[field], Number.MAX_SAFE_INTEGER)
    const rightOrder = positivePosition(right[field], Number.MAX_SAFE_INTEGER)
    if (leftOrder !== rightOrder) return leftOrder - rightOrder
    return (left.name ?? '').localeCompare(right.name ?? '', 'de')
  }
}

function insertAtPosition(
  members: OrderedMember[],
  current: OrderedMember,
  requestedPosition: number,
  field: 'sortOrder' | 'groupSortOrder',
) {
  const currentKey = memberKey(current.name)
  const uniqueMembers = Array.from(
    members
      .sort(byCurrentPosition(field))
      .reduce((byName, member) => {
        const key = memberKey(member.name)
        if (key && !byName.has(key)) byName.set(key, member)
        return byName
      }, new Map<string, OrderedMember>())
      .values(),
  )
  const withoutCurrent = uniqueMembers.filter(
    (member) => memberKey(member.name) !== currentKey,
  )
  const position = Math.min(Math.max(1, requestedPosition), withoutCurrent.length + 1)
  withoutCurrent.splice(position - 1, 0, current)
  return withoutCurrent
}

async function normalizeTeamOrderBeforePublish(
  props: DocumentActionProps,
  context: DocumentActionsContext,
) {
  const current = (props.draft ?? props.published) as TeamMemberDocument | null
  if (!current?.department?._ref) return

  const client = context.getClient({apiVersion})
  const lookup = await client.fetch<{
    companySlug?: string
    departmentSlug?: string
    groupDepartmentSlug?: string
  }>(
    `{
      "companySlug": *[_id == $companyId][0].slug.current,
      "departmentSlug": *[_id == $departmentId][0].slug.current,
      "groupDepartmentSlug": *[_id == $groupDepartmentId][0].slug.current
    }`,
    {
      companyId: current.company?._ref ?? '',
      departmentId: current.department._ref,
      groupDepartmentId: current.groupDepartmentRef?._ref ?? '',
    },
  )

  const companyDepartmentKey = current.department._ref
  const groupDepartmentKey =
    lookup.groupDepartmentSlug ??
    current.groupDepartment ??
    (lookup.companySlug === 'verwaltung'
      ? 'verwaltung'
      : lookup.companySlug === 'hrw'
        ? 'fachkraefteverwaltung'
        : lookup.departmentSlug)

  const members = await client.fetch<OrderedMember[]>(`*[
    _type == "teamMember" &&
    !(_id in path("drafts.**")) &&
    isVisible != false
  ]{
    _id,
    name,
    sortOrder,
    groupSortOrder,
    "companyDepartmentKey": department._ref,
    "groupDepartmentKey": coalesce(
      groupDepartmentRef->slug.current,
      groupDepartment,
      select(
        company->slug.current == "verwaltung" => "verwaltung",
        company->slug.current == "hrw" => "fachkraefteverwaltung",
        department->slug.current
      )
    )
  }`)

  const currentWithKeys: OrderedMember = {
    ...current,
    _id: publishedId(props.id),
    companyDepartmentKey,
    groupDepartmentKey,
  }
  const updates = new Map<string, {sortOrder?: number; groupSortOrder?: number}>()

  const companyMembers = members.filter(
    (member) => member.companyDepartmentKey === companyDepartmentKey,
  )
  const companyOrder = insertAtPosition(
    companyMembers,
    currentWithKeys,
    positivePosition(current.sortOrder, companyMembers.length + 1),
    'sortOrder',
  )
  companyOrder.forEach((orderedMember, index) => {
    const key = memberKey(orderedMember.name)
    companyMembers
      .filter((member) => memberKey(member.name) === key)
      .forEach((member) => {
        const id = publishedId(member._id)
        updates.set(id, {...updates.get(id), sortOrder: index + 1})
      })
  })

  if (groupDepartmentKey) {
    const groupMembers = members.filter(
      (member) => member.groupDepartmentKey === groupDepartmentKey,
    )
    const groupOrder = insertAtPosition(
      groupMembers,
      currentWithKeys,
      positivePosition(
        current.groupSortOrder,
        positivePosition(current.sortOrder, groupMembers.length + 1),
      ),
      'groupSortOrder',
    )
    groupOrder.forEach((orderedMember, index) => {
      const key = memberKey(orderedMember.name)
      groupMembers
        .filter((member) => memberKey(member.name) === key)
        .forEach((member) => {
          const id = publishedId(member._id)
          updates.set(id, {...updates.get(id), groupSortOrder: index + 1})
        })
    })
  }

  const currentId = publishedId(props.id)
  let transaction = client.transaction()
  let hasMutations = false
  for (const [id, values] of updates) {
    if (id === currentId) continue
    transaction = transaction.patch(id, (patch) => patch.set(values))
    hasMutations = true
  }
  if (hasMutations) await transaction.commit()
}

export function createOrderedTeamPublishAction(
  originalAction: DocumentActionComponent,
  context: DocumentActionsContext,
): DocumentActionComponent {
  return function OrderedTeamPublishAction(props) {
    const originalResult = originalAction(props)
    if (!originalResult) return null

    return {
      ...originalResult,
      onHandle: async () => {
        await normalizeTeamOrderBeforePublish(props, context)
        originalResult.onHandle?.()
      },
    }
  }
}

