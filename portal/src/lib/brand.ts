/**
 * Produktets navn, ett sted. Portalen het tidligere fem forskjellige ting
 * gjennom brukerreisen — TRENERLØFTET i skallene, «Trenerutdanningsportalen» i
 * e-postene, «Nivå ·» i aktiveringen — og et produkt som skifter navn mellom
 * invitasjonen og innloggingen er vanskelig å stole på.
 *
 * Antakelse (Sivert sov da valget ble tatt): «Trenerløftet» er navnet, fordi
 * det er det brukeren allerede møter i alle tre skall, på landingssiden og i
 * demo-URL-en. Skal det hete noe annet, er dette den ene filen som endres.
 */
export const BRAND_NAME = "Trenerløftet";

/** Versalformen brukes kun som logotype i skallenes toppfelt. */
export const BRAND_WORDMARK = "TRENERLØFTET";

export const BRAND_OWNER = "Norges Golfforbund";

/** Brukes i <title>: «Min læring · Trenerløftet». */
export function pageTitle(pagePurpose: string): string {
  return `${pagePurpose} · ${BRAND_NAME}`;
}
