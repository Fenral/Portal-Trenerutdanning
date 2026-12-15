import { pageTitle } from "@/lib/brand";

// Fallback-ruten for læringsløpet når studenten ikke har et valgt kurs i URL-en.
// Innholdet er studentens startside; tittelen sier hva ruten er, så ingen to
// ruter deler tittel (UU-02).
export const metadata = {
  title: pageTitle("Læringsløpet"),
};

export { default } from "../page";
