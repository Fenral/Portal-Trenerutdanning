/**
 * Produktets navn, ett sted. Portalen het tidligere fem forskjellige ting
 * gjennom brukerreisen — TRENERLØFTET i skallene, «Trenerutdanningsportalen» i
 * e-postene, «Nivå ·» i aktiveringen — og et produkt som skifter navn mellom
 * invitasjonen og innloggingen er vanskelig å stole på.
 *
 * Navnet er «Trenerutdanning» (bestemt av Sivert 17.12.2026; het tidligere
 * «Trenerløftet»). Skal det hete noe annet, er dette den ene filen som endres.
 */
export const BRAND_NAME = "Trenerutdanning";

/** Versalformen brukes kun som logotype i skallenes toppfelt. */
export const BRAND_WORDMARK = "TRENERUTDANNING";

export const BRAND_OWNER = "Norges Golfforbund";

/** Brukes i <title>: «Min læring · Trenerutdanning». */
export function pageTitle(pagePurpose: string): string {
  return `${pagePurpose} · ${BRAND_NAME}`;
}
