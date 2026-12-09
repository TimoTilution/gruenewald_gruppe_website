export const visibleCompaniesQuery = `*[_type == "company" && isVisible != false] | order(sortOrder asc, title asc) {
  _id,
  title,
  "slug": slug.current,
  sortOrder
}`;

export const visibleTeamMembersQuery = `*[_type == "teamMember" && isVisible != false] | order(sortOrder asc, name asc) {
  _id,
  _updatedAt,
  name,
  role,
  degree,
  email,
  phone,
  groupDepartment,
  "groupDepartmentRef": groupDepartmentRef->{title, "slug": slug.current, sortOrder},
  sortOrder,
  groupSortOrder,
  imageAlt,
  photo,
  legacyImagePath,
  "company": company->{title, "slug": slug.current, sortOrder},
  "department": department->{title, "slug": slug.current, sortOrder}
}`;

export const visibleGroupTeamDepartmentsQuery = `*[_type == "groupTeamDepartment" && isVisible != false] | order(sortOrder asc, title asc) {
  _id,
  _updatedAt,
  title,
  "slug": slug.current,
  sortOrder
}`;

export const gruenewaldContactPeopleQuery = `*[
  _type == "teamMember" &&
  isVisible != false &&
  company->slug.current == "gruenewald" &&
  gruenewaldContactPosition in ["primary", "project-lead"]
] | order(sortOrder asc, name asc) {
  _id,
  name,
  role,
  email,
  phone,
  imageAlt,
  photo,
  legacyImagePath,
  gruenewaldContactPosition
}`;

export const visibleReferencesQuery = `*[_type == "projectReference" && isVisible != false] | order(sortOrder asc, title asc) {
  _id,
  title,
  "slug": slug.current,
  location,
  clientType,
  description,
  sortOrder,
  isFeatured,
  coverImage,
  coverImageAlt,
  gallery,
  "company": company->{title, "slug": slug.current},
  "category": category->{title, "slug": slug.current}
}`;

export const visibleWebsitePagesQuery = `*[_type == "websitePage" && isVisible != false] | order(sortOrder asc, title asc) {
  _id,
  pageKey,
  title,
  eyebrow,
  heroTitle,
  heroText,
  primaryCtaLabel,
  primaryCtaHref,
  secondaryCtaLabel,
  secondaryCtaHref,
  introTitle,
  introText,
  heroImage,
  heroImageAlt,
  sortOrder
}`;

export const groupPageConfigQuery = `*[_type == "groupPageConfig" && isVisible != false][0] {
  _id,
  title,
  heroCards,
  aboutEyebrow,
  aboutTitle,
  aboutText,
  uspEyebrow,
  uspCards,
  highlights,
  referencesEyebrow,
  referencesTitle,
  referencesText,
  showReferenceToggleOnDesktop
}`;
