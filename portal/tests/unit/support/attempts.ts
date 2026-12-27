type Row = Record<string, unknown>;

/**
 * Svarer på `list_enrollment_attempts` ut fra de samme tabellradene testen
 * ellers bruker: standardfristen, eller deltakerens egen, på første forsøk.
 * Reglene for forsøkene testes i databasen (041_three_attempts).
 */
export function attemptsRpc(tables: Record<string, Row[]>) {
  return async (
    name: string,
    args: Readonly<{ target_enrollment_ids: readonly string[] }>,
  ) => {
    if (name !== "list_enrollment_attempts") {
      return { data: null, error: { message: `Ukjent RPC: ${name}` } };
    }
    const definitions = [
      ...(tables.assignment_definitions ?? []).map((row) => ({
        kind: "assignment",
        activityId: row.activity_id,
        deadline: row.default_deadline,
      })),
      ...(tables.practice_definitions ?? [])
        .filter((row) => row.deadline_on)
        .map((row) => ({
          kind: "practice",
          activityId: row.activity_id,
          deadline: `${row.deadline_on}T22:59:00Z`,
        })),
    ];
    return {
      data: args.target_enrollment_ids.flatMap((enrollmentId) =>
        definitions.map((definition) => {
          const own = (tables.assignment_deadline_overrides ?? []).find(
            (row) =>
              row.enrollment_id === enrollmentId &&
              row.activity_id === definition.activityId,
          );
          const deadline = own?.deadline ?? definition.deadline;
          return {
            enrollment_id: enrollmentId,
            activity_id: definition.activityId,
            kind: definition.kind,
            attempt: 1,
            deadline,
            deadlines: [
              deadline,
              "2099-01-01T00:00:00Z",
              "2099-03-01T00:00:00Z",
            ],
            pending: false,
            exhausted: false,
          };
        }),
      ),
      error: null,
    };
  };
}
