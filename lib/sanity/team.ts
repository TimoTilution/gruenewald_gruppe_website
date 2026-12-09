import { sanityClient } from "@/lib/sanity/client";
import { urlForSanityImage } from "@/lib/sanity/image";
import { getTeamMemberSlug } from "@/lib/team-member-path";
import {
  gruenewaldContactPeopleQuery,
  visibleGroupTeamDepartmentsQuery,
  visibleTeamMembersQuery,
} from "@/lib/sanity/queries";

type CompanySlug =
  | "tilution"
  | "gruenewald"
  | "clay-construction"
  | "verwaltung"
  | "hrw";

export type CmsTeamCategory = {
  id: string;
  label: string;
};

export type CmsTeamMember = {
  analyticsId: string;
  updatedAt?: string;
  canonicalPath?: string;
  name: string;
  degree?: string;
  role: string;
  categoryId: string;
  imageSrc?: string;
  imagePosition?: string;
  email?: string;
  phone?: string;
};

export type CmsTeamData = {
  categories: CmsTeamCategory[];
  members: CmsTeamMember[];
};

type SanityTeamMember = {
  _id: string;
  _updatedAt?: string;
  name?: string;
  role?: string;
  degree?: string;
  email?: string;
  phone?: string;
  groupDepartment?: string;
  groupDepartmentRef?: {
    title?: string;
    slug?: string;
    sortOrder?: number;
  };
  sortOrder?: number;
  groupSortOrder?: number;
  imageAlt?: string;
  photo?: unknown;
  legacyImagePath?: string;
  company?: {
    title?: string;
    slug?: CompanySlug;
    sortOrder?: number;
  };
  department?: {
    title?: string;
    slug?: string;
    sortOrder?: number;
  };
};

type SanityGroupDepartment = {
  _id: string;
  _updatedAt?: string;
  title?: string;
  slug?: string;
  sortOrder?: number;
};

export type GruenewaldContactPerson = {
  name: string;
  role: string;
  imageSrc: string;
  imageAlt: string;
  email?: string;
  phone?: string;
};

export type GruenewaldContactPeople = {
  primary: GruenewaldContactPerson;
  projectLead: GruenewaldContactPerson;
};

type SanityGruenewaldContactPerson = SanityTeamMember & {
  gruenewaldContactPosition?: "primary" | "project-lead";
};

const fallbackGruenewaldContactPeople: GruenewaldContactPeople = {
  primary: {
    name: "Myroslava Golovach",
    role: "Backoffice Managerin",
    imageSrc: "/images/gruenewald/myroslava-golovach.png",
    imageAlt: "Myroslava Golovach, Backoffice Managerin",
    email: "golovach@gruenewaldgmbh.de",
    phone: "01511 4493597",
  },
  projectLead: {
    name: "Sven Schulze",
    role: "Projekt- & Bauleiter",
    imageSrc: "/images/gruenewald/sven-schulze.png",
    imageAlt: "Sven Schulze, Projekt- und Bauleiter",
  },
};

const fallbackGroupCategories: CmsTeamCategory[] = [
  { id: "geschaeftsfuehrung", label: "Geschäftsführung" },
  { id: "vertrieb", label: "Vertrieb" },
  { id: "produktion", label: "Produktion" },
  { id: "marketing", label: "Marketing" },
  { id: "zentrale-dienste", label: "Zentrale Dienste" },
  { id: "verwaltung", label: "Verwaltung" },
  { id: "fachkraefteverwaltung", label: "Fachkräfteverwaltung" },
];

const groupCompanySlugs = new Set<CompanySlug>([
  "tilution",
  "gruenewald",
  "clay-construction",
  "verwaltung",
  "hrw",
]);

const companySlugsByVariant = {
  tilution: new Set<CompanySlug>(["tilution"]),
  clay: new Set<CompanySlug>(["clay-construction"]),
  group: groupCompanySlugs,
  verwaltung: new Set<CompanySlug>(["verwaltung"]),
} satisfies Record<"tilution" | "clay" | "group" | "verwaltung", Set<CompanySlug>>;

const indexableCompanyTeamBasePaths = new Map<CompanySlug, string>([
  ["tilution", "/tilution/team"],
  ["clay-construction", "/clay-construction/team"],
  ["verwaltung", "/verwaltung/team"],
]);

function cleanText(value?: string) {
  const trimmed = value?.trim();
  return trimmed || undefined;
}

function getImageSrc(member: SanityTeamMember) {
  if (member.photo) {
    return urlForSanityImage(member.photo).width(900).quality(88).url();
  }

  return cleanText(member.legacyImagePath);
}

export async function getGruenewaldContactPeople(): Promise<GruenewaldContactPeople> {
  try {
    const people = await sanityClient.fetch<SanityGruenewaldContactPerson[]>(
      gruenewaldContactPeopleQuery,
      {},
      { next: { revalidate: 60 } },
    );

    const resolvePerson = (
      position: "primary" | "project-lead",
      fallback: GruenewaldContactPerson,
    ) => {
      const person = people.find(
        (entry) => entry.gruenewaldContactPosition === position,
      );
      const name = cleanText(person?.name);
      const role = cleanText(person?.role);
      const imageSrc = person ? getImageSrc(person) : undefined;

      if (!person || !name || !role || !imageSrc) return fallback;

      return {
        name,
        role,
        imageSrc,
        imageAlt: cleanText(person.imageAlt) ?? `${name}, ${role}`,
        email: cleanText(person.email),
        phone: cleanText(person.phone),
      };
    };

    return {
      primary: resolvePerson("primary", fallbackGruenewaldContactPeople.primary),
      projectLead: resolvePerson("project-lead", fallbackGruenewaldContactPeople.projectLead),
    };
  } catch (error) {
    console.warn("Sanity Gruenewald contact people could not be loaded.", error);
    return fallbackGruenewaldContactPeople;
  }
}

function getCategoryId(member: SanityTeamMember, variant: "tilution" | "clay" | "group" | "verwaltung") {
  if (variant === "group") {
    const referencedGroupDepartment = cleanText(member.groupDepartmentRef?.slug);
    if (referencedGroupDepartment) return referencedGroupDepartment;

    const selectedGroupDepartment = cleanText(member.groupDepartment);
    if (selectedGroupDepartment) return selectedGroupDepartment;

    if (member.company?.slug === "verwaltung") return "verwaltung";
    if (member.company?.slug === "hrw") return "fachkraefteverwaltung";
  }

  return member.department?.slug ?? "";
}

function normalizeKey(value?: string) {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Former employees can remain in Sanity for editorial history, but must not
// reappear on the website, in generated profile pages or in the sitemap.
const retiredTeamMemberSlugs = new Set(["sven-kapke"]);

function isRetiredTeamMember(name?: string) {
  return retiredTeamMemberSlugs.has(normalizeKey(name));
}

function getRole(member: SanityTeamMember, variant: "tilution" | "clay" | "group" | "verwaltung") {
  if (
    variant === "group" &&
    member.company?.slug === "hrw" &&
    normalizeKey(member.name) === "norbert-bartholomaus"
  ) {
    return "Geschäftsführer der HRW GmbH";
  }

  return cleanText(member.role) ?? "";
}

function bySortAndLabel(
  left: { sortOrder?: number; label?: string; name?: string },
  right: { sortOrder?: number; label?: string; name?: string },
) {
  const leftOrder = left.sortOrder ?? Number.MAX_SAFE_INTEGER;
  const rightOrder = right.sortOrder ?? Number.MAX_SAFE_INTEGER;

  if (leftOrder !== rightOrder) {
    return leftOrder - rightOrder;
  }

  return (left.label ?? left.name ?? "").localeCompare(
    right.label ?? right.name ?? "",
    "de",
  );
}

function getMemberSortOrder(
  member: SanityTeamMember,
  variant: "tilution" | "clay" | "group" | "verwaltung",
) {
  return variant === "group"
    ? member.groupSortOrder ?? member.sortOrder
    : member.sortOrder;
}

function compareMembers(
  left: SanityTeamMember,
  right: SanityTeamMember,
  variant: "tilution" | "clay" | "group" | "verwaltung",
) {
  return bySortAndLabel(
    { sortOrder: getMemberSortOrder(left, variant), name: left.name },
    { sortOrder: getMemberSortOrder(right, variant), name: right.name },
  );
}

export async function getCmsTeamData(
  variant: "tilution" | "clay" | "group" | "verwaltung",
): Promise<CmsTeamData | null> {
  try {
    const companySlugs = companySlugsByVariant[variant];
    const [sanityMembers, sanityGroupDepartments] = await Promise.all([
      sanityClient.fetch<SanityTeamMember[]>(
        visibleTeamMembersQuery,
        {},
        { next: { revalidate: 60 } },
      ),
      variant === "group"
        ? sanityClient.fetch<SanityGroupDepartment[]>(
            visibleGroupTeamDepartmentsQuery,
            {},
            { next: { revalidate: 60 } },
          )
        : Promise.resolve([]),
    ]);

    const relevantMembers = sanityMembers.filter((member) => {
      const companySlug = member.company?.slug;
      return Boolean(
        companySlug &&
          companySlugs.has(companySlug) &&
          cleanText(member.name) &&
          !isRetiredTeamMember(member.name) &&
          cleanText(member.role) &&
          cleanText(member.department?.slug),
      );
    });

    if (relevantMembers.length === 0) {
      return null;
    }

    const indexableCompanyPathsByPerson = sanityMembers.reduce(
      (pathsByPerson, member) => {
        const companySlug = member.company?.slug;
        const teamBasePath = companySlug
          ? indexableCompanyTeamBasePaths.get(companySlug)
          : undefined;
        const name = cleanText(member.name);
        if (!teamBasePath || !name || isRetiredTeamMember(name)) return pathsByPerson;

        const personKey = normalizeKey(name);
        const paths = pathsByPerson.get(personKey) ?? new Set<string>();
        paths.add(`${teamBasePath}/${getTeamMemberSlug(name)}`);
        pathsByPerson.set(personKey, paths);
        return pathsByPerson;
      },
      new Map<string, Set<string>>(),
    );

    const uniqueMembers = Array.from(
      relevantMembers
        .sort((left, right) => compareMembers(left, right, variant))
        .reduce((membersByKey, member) => {
          const categoryId = getCategoryId(member, variant);
          const companyScope = variant === "group" ? "group" : member.company?.slug;
          const key = [
            companyScope,
            categoryId,
            normalizeKey(member.name),
          ].join(":");

          if (!membersByKey.has(key)) {
            membersByKey.set(key, member);
          }

          return membersByKey;
        }, new Map<string, SanityTeamMember>())
        .values(),
    );

    const categoryMap = new Map<
      string,
      CmsTeamCategory & { sortOrder?: number }
    >();

    uniqueMembers.forEach((member) => {
      if (variant === "group") return;

      const departmentSlug = member.department?.slug;
      const departmentTitle = cleanText(member.department?.title);
      if (!departmentSlug || !departmentTitle) return;

      const existingCategory = categoryMap.get(departmentSlug);
      const sortOrder = member.department?.sortOrder;

      if (!existingCategory) {
        categoryMap.set(departmentSlug, {
          id: departmentSlug,
          label: departmentTitle,
          sortOrder,
        });
        return;
      }

      if (
        sortOrder !== undefined &&
        (existingCategory.sortOrder === undefined ||
          sortOrder < existingCategory.sortOrder)
      ) {
        existingCategory.sortOrder = sortOrder;
      }
    });

    const configuredGroupCategories = sanityGroupDepartments
      .filter((department) => cleanText(department.slug) && cleanText(department.title))
      .map((department) => ({
        id: cleanText(department.slug) ?? "",
        label: cleanText(department.title) ?? "",
        sortOrder: department.sortOrder,
      }))
      .sort(bySortAndLabel)
      .map(({ id, label }) => ({ id, label }));

    const availableGroupCategories = configuredGroupCategories.length > 0
      ? configuredGroupCategories
      : fallbackGroupCategories;

    const categories = variant === "group"
      ? availableGroupCategories.filter((category) =>
          uniqueMembers.some(
            (member) => getCategoryId(member, "group") === category.id,
          ),
        )
      : Array.from(categoryMap.values())
          .sort(bySortAndLabel)
          .map(({ id, label }) => ({ id, label }));

    const members = uniqueMembers
      .sort((left, right) => compareMembers(left, right, variant))
      .map<CmsTeamMember>((member) => {
        const name = cleanText(member.name) ?? "";
        const personKey = normalizeKey(name);
        const companyPaths = Array.from(
          indexableCompanyPathsByPerson.get(personKey) ?? [],
        );

        return {
          analyticsId: member._id,
          updatedAt: cleanText(member._updatedAt),
          canonicalPath:
            companyPaths.length === 1
              ? companyPaths[0]
              : `/team/${getTeamMemberSlug(name)}`,
          name,
          degree: cleanText(member.degree),
          role: getRole(member, variant),
          categoryId: getCategoryId(member, variant),
          imageSrc: getImageSrc(member),
          email: cleanText(member.email),
          phone: cleanText(member.phone),
        };
      });

    return { categories, members };
  } catch (error) {
    console.warn("Sanity team data could not be loaded.", error);
    return null;
  }
}
