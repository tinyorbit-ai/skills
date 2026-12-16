# SQL Semantics Focus Pack

Load for SQL files, embedded SQL and changes to generated SQL, including query
builders, report configuration and column mappings.

## Newly queried warehouse columns

1. Compare the queries before and after the change. Trace new selections, joins,
   filters and grouping through aliases to each physical table or view and column.
   Include existing fields first used at runtime. Check the default query too.
   An optional filter can add a selection even when the filter is absent.
2. Verify each pair against authorized read-only warehouse metadata or the final
   output of the deployed model (e.g. dbt). Respect identifier casing and quoting.
   A field in an intermediate query, application type, mock, snapshot or sibling
   table proves nothing about the target. A merged model may still await deployment.
3. In the receipts, list each relation, the columns checked, the evidence source
   and any gaps. Keep private details out of public reviews. Anchor findings to
   the change that activates the read.

A reachable query that references a confirmed missing column is **critical**.
If a new read can go live before the column exists, or you cannot verify the
column after checking available sources, withhold approval (**major**). Name the
unresolved dependency and distinguish lack of access from confirmed absence.
For staged rollouts, apply `../scope.md` on pre-deploy evidence and verify that
the read stays disabled until the column is available.

## Query semantics

Look for:

- Join fan-out that changes grain: a one-to-many join duplicating rows into downstream aggregates, or a `DISTINCT` added to mask fan-out instead of fixing the join or grain.
- `LEFT JOIN` silently becoming an inner join because a `WHERE` clause filters on the right table's columns; the filter belongs in the `ON` clause or a pre-filtered subquery.
- NULL traps: `NOT IN` with a NULL in the list matching nothing, `COUNT(col)` vs `COUNT(*)` on nullable columns, `!=` comparisons dropping NULL rows, `COALESCE` defaults masking upstream data problems.
- Window functions: wrong `PARTITION BY` or `ORDER BY` for the stated intent, the default `RANGE` frame double-counting ties where `ROWS` was intended, `ROW_NUMBER` dedup with a non-deterministic ordering (missing tiebreaker).
- Set operations and arithmetic: `UNION` deduplicating where `UNION ALL` was intended (or the reverse), integer division truncating, division by zero on empty or filtered groups.
- Date and time boundaries: `BETWEEN` on timestamps clipping the final day, closed ranges where half-open (`>= start AND < end`) was intended, timezone-naive comparisons across zones or DST.
- Implicit casts, collation, and case sensitivity changing match or join behavior, especially in queries meant to run on more than one dialect.

Good findings name the rows that get duplicated, dropped, or misbucketed, sketch a concrete input that goes wrong when short, and suggest the smallest safer rewrite: fix the join key or grain, move the filter into the `ON` clause, use a half-open range, add the tiebreaker.

Reference basis: standard SQL semantics and common analytical query defects.
