-- Den som følger praksisen heter kontaktperson på alle nivåer (Sivert
-- 30.12.2026), ikke veileder eller mentor. Bare kravteksten endres. Temaet
-- «Innlevering» i publiserte læringsløp røres ikke: publiserte løp er låst, og
-- navnet vises ingen steder.

update public.practice_requirements
set description = regexp_replace(
  regexp_replace(
    regexp_replace(
      description, ', (veileder|mentor) eller kontaktperson', ' eller kontaktperson', 'g'
    ),
    '\m(veileder|mentor) eller kontaktperson', 'kontaktperson', 'g'
  ),
  '\m(veileder|mentor)\M', 'kontaktperson', 'g'
)
where description ~ '\m(veileder|mentor)\M';
