"use client";

/**
 * Siste skanse: erstatter rot-layouten, så verken globale stiler eller
 * skriftene våre er tilgjengelige her. Alt må stå inline, og verdiene er
 * med vilje kopiert fra tokens.css i stedet for å importeres.
 */
export default function GlobalError({
  error,
  retry,
}: Readonly<{ error: Error & { digest?: string }; retry: () => void }>) {
  return (
    <html lang="nb">
      <body
        style={{
          margin: 0,
          background: "#e9f2f4",
          color: "#242322",
          fontFamily:
            '"Titillium Web", "Avenir Next", "Segoe UI", Helvetica, Arial, sans-serif',
        }}
      >
        <title>Portalen er utilgjengelig · Trenerutdanning</title>
        <main
          style={{
            display: "grid",
            maxWidth: "34rem",
            margin: "0 auto",
            padding: "4rem 1rem",
            gap: "1rem",
            justifyItems: "start",
          }}
        >
          <h1
            style={{
              margin: 0,
              fontSize: "1.75rem",
              letterSpacing: "-0.03em",
              lineHeight: 1.16,
            }}
          >
            Portalen er utilgjengelig
          </h1>
          <p style={{ margin: 0, color: "#5f6b65", lineHeight: 1.6 }}>
            Noe gikk galt da siden skulle lastes. Prøv igjen — står feilen, vent
            noen minutter og last siden på nytt.
          </p>
          <button
            onClick={() => retry()}
            style={{
              minHeight: "3rem",
              marginTop: "0.5rem",
              padding: "0.75rem 1.5rem",
              border: "none",
              borderRadius: "0.5rem",
              background: "#39724e",
              color: "#ffffff",
              cursor: "pointer",
              font: "inherit",
              fontSize: "0.9375rem",
              fontWeight: 700,
            }}
            type="button"
          >
            Prøv igjen
          </button>
          {error.digest ? (
            <p
              style={{
                margin: "1.5rem 0 0",
                color: "#5f6b65",
                fontSize: "0.75rem",
              }}
            >
              Referanse ved feilmelding: <strong>{error.digest}</strong>
            </p>
          ) : null}
        </main>
      </body>
    </html>
  );
}
