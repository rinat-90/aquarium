export const dayOf = (time: string) =>
  new Date(time).toLocaleDateString(undefined, { dateStyle: 'medium' });

export const countOf = (count: number, one: string, many: string) =>
  `${count.toLocaleString()} ${count === 1 ? one : many}`;

/** Accounts from the first weeks may have no name. */
export const nameOf = (person: { name: string | null; email: string }) =>
  person.name?.trim() || person.email;
