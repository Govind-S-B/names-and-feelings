export interface Reading {
  phones: string[];
  source: string;
  boundaries?: number[];
}
export interface Name {
  name: string;
  domain?: string;
  reading?: Reading;
}
export function nameFrom(label: string, reading?: Reading): Name {
  const name = label.trim(),
    lower = name.toLowerCase();
  if (!name || name.length > 80 || /[\p{C}\p{Zl}\p{Zp}]/u.test(name))
    throw new Error("Invalid name");
  return {
    name: /^[a-z]/.test(name) ? name[0].toUpperCase() + name.slice(1) : name,
    ...(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(lower)
      ? { domain: lower + ".com" }
      : {}),
    ...(reading ? { reading } : {}),
  };
}
