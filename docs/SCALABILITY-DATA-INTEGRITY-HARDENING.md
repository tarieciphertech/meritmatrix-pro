# Scalability, Data Integrity & Performance Hardening

## Audit findings from the colleague review

This repository already contains several of the requested foundations:

- School, guardian and enrolment list endpoints accept bounded `limit` and `offset` parameters.
- Guardian records are separate from student records, with a many-to-many `student_guardians` association.
- The guardian relationship stores relationship type, primary contact, emergency contact and notification preference.
- Enrolments are separate historical records linked to a student, class and academic year.
- Cross-school checks exist for enrolment creation and guardian/student association.
- Automated tests already cover school isolation, guardian relationships and enrolment workflows.

The hardening work must extend these foundations rather than duplicate them.

## Changes in this milestone

### Searchable school directory API

`GET /api/v1/schools/search?q=<term>&limit=20&offset=0`

- Searches active schools by name or school code.
- Returns only `id` and `name` for selector efficiency.
- Returns `total`, `limit`, `offset` and `has_more` pagination metadata.
- Platform administrators can search the active platform directory.
- Other users are restricted to their school membership; linked staff are additionally restricted to their employment school.
- School administrators with malformed multi-school membership fail closed.

The existing `GET /api/v1/schools` endpoint remains available for existing clients. Client-side selector integration should use the search endpoint rather than assume the first 200 schools are the entire directory.

### Enrolment identifiers

When an enrolment is created without an explicit number, the backend now generates an identifier in this format:

`ENR-{SCHOOL_CODE}-{YEAR}-{RANDOM_SUFFIX}`

Example: `ENR-TEST001-2024-AB12CD34`

The random suffix avoids exposing the total enrolment count. Existing explicitly supplied enrolment numbers remain supported for backward compatibility. A database uniqueness constraint should be introduced only after a production duplicate-number preflight, so existing data is not put at risk.

## Existing controls to preserve and verify

### Tenant isolation
- Keep school scope checks in backend services and routers.
- Verify every list, detail, update, delete, export and report endpoint is scoped.
- Test with two schools and attempt cross-school reads and writes.
- Do not rely on frontend school selection as an access-control mechanism.

### Pagination
- Continue using bounded page sizes (maximum 200 where currently defined).
- Apply filtering before pagination.
- Use deterministic ordering for stable page results.
- For large datasets, prefer cursor pagination after measuring offset-query performance.
- Consider count-free pagination for high-volume screens if exact totals become expensive.

### Guardian relationships
- Preserve the existing many-to-many relationship.
- Keep primary guardian uniqueness enforced in service logic and test it under concurrent writes before relying on it for critical workflows.
- Keep guardian portal access limited to linked students.
- Test guardian creation, linking, activation and portal sign-in as separate workflow steps.

### Rate limiting
No application-level rate limiter was identified in the reviewed FastAPI entrypoint or dependency list. This is an audit finding, not proof that the edge proxy has no limits.

Recommended first layer: Nginx rate limiting for authentication and other abuse-sensitive routes, with shared policy across all API workers. Example configuration to adapt and validate in the server's Nginx site:

```nginx
limit_req_zone $binary_remote_addr zone=meritmatrix_auth:10m rate=5r/m;
limit_req_zone $binary_remote_addr zone=meritmatrix_api:10m rate=30r/s;

location /api/v1/auth/ {
    limit_req zone=meritmatrix_auth burst=5 nodelay;
    proxy_pass http://127.0.0.1:8000;
}

location /api/ {
    limit_req zone=meritmatrix_api burst=60 nodelay;
    proxy_pass http://127.0.0.1:8000;
}
```

These are starting examples, not production-ready universal limits. Confirm actual auth paths, legitimate school traffic, proxy headers, client IP handling and Nginx include order before applying. Return a consistent 429 response and monitor false positives. Do not rate-limit health checks or trusted internal traffic accidentally.

### Background logging
The existing logger writes to stdout and applies sensitive-content redaction. Do not move critical audit writes to a best-effort fire-and-forget task. Financial and security audit events must be committed durably with the business transaction or placed on a durable queue with retry and dead-letter handling. Non-critical diagnostics can be shipped asynchronously by the container logging driver or log collector.

### Performance testing
Use the k6 script in `tests/performance/schools-search.js`. Run against staging first:

```bash
k6 run -e API_BASE_URL=https://staging-api.example.com -e AUTH_TOKEN=<test-token> tests/performance/schools-search.js
```

Start with low virtual-user counts, then increase gradually. Never run stress tests against production without an agreed window, monitoring and rollback plan. Record p50/p95/p99 latency, error rate, throughput, database CPU, memory, connection-pool saturation and Nginx upstream timings.

### Mobile responsiveness
The existing application shell uses responsive Tailwind breakpoints and a mobile navigation drawer. This is a useful baseline, but not proof of end-to-end mobile readiness. Validate at minimum 360px, 390px, 768px and desktop widths. Check navigation, school selection, long tables, modals, forms, timetable grids, finance screens and report downloads. Avoid horizontal overflow except within intentionally scrollable tables.

## Release and acceptance checklist

- [ ] Backend tests pass, including new school-search and enrolment-number tests.
- [ ] Frontend build and tests pass.
- [ ] School search returns only accessible schools and stable pages.
- [ ] School selector uses the search endpoint; it does not silently cap the directory at 200.
- [ ] Guardian creation and guardian-student linking are tested in the browser.
- [ ] Cross-school guardian and enrolment requests are rejected.
- [ ] Enrolment numbers are generated when omitted and displayed in the enrolment UI.
- [ ] Rate limits are reviewed and configured at the edge before production rollout.
- [ ] Background audit events remain durable.
- [ ] k6 baseline is captured in staging.
- [ ] Mobile acceptance checks are completed.
- [ ] Production database backup is verified before any migration or data transformation.

## Deployment safety

This milestone is code and test preparation. It does not apply production Nginx changes, run production load tests, alter the live database, or restart containers. Apply those operational changes only after reviewing the PR, CI results and a production backup.
