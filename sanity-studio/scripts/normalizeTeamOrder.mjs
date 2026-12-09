import {getCliClient} from 'sanity/cli'

const commit = process.argv.includes('--commit')
const client = getCliClient({apiVersion: '2026-12-09'})

const members = await client.fetch(`*[
  _type == "teamMember" &&
  !(_id in path("drafts.**")) &&
  isVisible != false &&
  name != "Sven Kapke"
] {
  _id,
  name,
  sortOrder,
  groupSortOrder,
  "companyDepartmentKey": department._ref,
  "companyDepartmentLabel": department->title,
  "companyLabel": company->title,
  "groupDepartmentKey": coalesce(
    groupDepartmentRef->slug.current,
    groupDepartment,
    select(
      company->slug.current == "verwaltung" => "verwaltung",
      company->slug.current == "hrw" => "fachkraefteverwaltung",
      department->slug.current
    )
  ),
  "groupDepartmentLabel": coalesce(
    groupDepartmentRef->title,
    groupDepartment,
    select(
      company->slug.current == "verwaltung" => "Verwaltung",
      company->slug.current == "hrw" => "Fachkräfteverwaltung",
      department->title
    )
  )
}`)

function positivePosition(value) {
  return Number.isInteger(value) && value > 0 ? value : Number.MAX_SAFE_INTEGER
}

function sortMembers(field) {
  return (left, right) => {
    const difference = positivePosition(left[field]) - positivePosition(right[field])
    return difference || (left.name ?? '').localeCompare(right.name ?? '', 'de')
  }
}

function groupBy(items, key) {
  const groups = new Map()
  for (const item of items) {
    const value = item[key]
    if (!value) continue
    const group = groups.get(value) ?? []
    group.push(item)
    groups.set(value, group)
  }
  return groups
}

function memberKey(name) {
  return (name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function assignLogicalPositions(group, field, order) {
  const membersByName = new Map()
  for (const member of group.sort(order)) {
    const key = memberKey(member.name)
    const matches = membersByName.get(key) ?? []
    matches.push(member)
    membersByName.set(key, matches)
  }

  Array.from(membersByName.values()).forEach((matchingDocuments, index) => {
    for (const member of matchingDocuments) {
      updates.set(member._id, {...updates.get(member._id), [field]: index + 1})
    }
  })
}

const updates = new Map()
const companyGroups = groupBy(members, 'companyDepartmentKey')
for (const group of companyGroups.values()) {
  assignLogicalPositions(group, 'sortOrder', sortMembers('sortOrder'))
}

const groupPageGroups = groupBy(members, 'groupDepartmentKey')
for (const group of groupPageGroups.values()) {
  assignLogicalPositions(
    group,
    'groupSortOrder',
    (left, right) => {
      const leftOrder = Number.isInteger(left.groupSortOrder)
        ? left.groupSortOrder
        : left.sortOrder
      const rightOrder = Number.isInteger(right.groupSortOrder)
        ? right.groupSortOrder
        : right.sortOrder
      return (
        positivePosition(leftOrder) - positivePosition(rightOrder) ||
        (left.name ?? '').localeCompare(right.name ?? '', 'de')
      )
    },
  )
}

const changes = members
  .map((member) => ({
    ...member,
    nextSortOrder: updates.get(member._id)?.sortOrder,
    nextGroupSortOrder: updates.get(member._id)?.groupSortOrder,
  }))
  .filter(
    (member) =>
      member.sortOrder !== member.nextSortOrder ||
      member.groupSortOrder !== member.nextGroupSortOrder,
  )

console.log(`${members.length} sichtbare Mitarbeiter geprüft.`)
console.log(`${changes.length} Datensätze werden neu nummeriert.`)
for (const member of changes) {
  console.log(
    `${member.name}: Unternehmen ${member.sortOrder ?? '-'} -> ${member.nextSortOrder}; ` +
      `Gruppe ${member.groupSortOrder ?? '-'} -> ${member.nextGroupSortOrder}`,
  )
}

if (!commit) {
  console.log('Probelauf beendet. Für die Übernahme --commit ergänzen.')
  process.exit(0)
}

let transaction = client.transaction()
for (const member of changes) {
  transaction = transaction.patch(member._id, (patch) =>
    patch.set({
      sortOrder: member.nextSortOrder,
      groupSortOrder: member.nextGroupSortOrder,
    }),
  )
}
await transaction.commit()
console.log('Die lückenlosen Bereichsreihenfolgen wurden gespeichert.')
