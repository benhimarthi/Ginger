export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export const num = (id: string) => +$<HTMLInputElement>(id).value;
