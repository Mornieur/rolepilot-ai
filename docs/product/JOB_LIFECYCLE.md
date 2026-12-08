# Job lifecycle

Each persisted job has an independent manual decision for each candidate profile. `new` means that no explicit decision row exists. Explicit states are `saved`, `ignored`, `applied`, and `rejected`.

Any manual transition is allowed. The relation row keeps timestamps and an optional note (up to 2,000 characters), edited on `/applications`; saving a decision never clears it. `rejected` is the person's own triage ("Não tenho interesse"), not a refusal from the company.

Marking a job as `applied` opens one tracked application for that profile and job (E4, ADR-009). Its stage is separate from the decision: `applied` (Candidatada), `interview` (Entrevista), `offer` (Proposta), `rejected` (Recusada, by the company) and `withdrawn` (Desistência). Any manual stage change is allowed and recorded as an event with a timestamp; "Desfazer última mudança" reverts one change at a time through a `correction` event. Repeating `applied` or changing the decision later never duplicates or removes the application. Applications imported from `applied` decisions older than E4 have an unknown application date. A job action does not alter the job or profile, trigger AI or notifications, or submit an application automatically.

Future closing rules require three successful collections without the job; provider failures do not count. Source updates do not resend notifications by default.
