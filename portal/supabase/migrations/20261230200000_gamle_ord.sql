-- Ord som er tatt ut av portalen (30.12.2026): «veileder» heter mentor, også i
-- kravteksten på Praksis. Bare tekst endres. Temaet «Innlevering» i publiserte
-- læringsløp røres ikke: publiserte løp er låst, og navnet vises ingen steder.

update public.practice_requirements
set description = regexp_replace(description, '\mveileder\M', 'mentor', 'g')
where description ~ '\mveileder\M';
