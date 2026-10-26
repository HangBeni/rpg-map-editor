ALTER TABLE "token_template" ALTER COLUMN "metadata" SET DEFAULT '{"type":"character","iconPreset":"swords","inventory":[],"abilities":[],"customGroups":[],"extras":{"notes":"","tags":[]}}'::jsonb; --> statement-breakpoint
WITH "normalized_token_template_metadata" AS (
	SELECT
		"id",
		CASE
			WHEN jsonb_typeof("metadata") = 'object' THEN "metadata"
			ELSE '{}'::jsonb
		END AS "metadata"
	FROM "token_template"
)
UPDATE "token_template"
SET "metadata" = jsonb_set(
	jsonb_set(
		jsonb_set(
			jsonb_set(
				jsonb_set(
					jsonb_set(
						"normalized_token_template_metadata"."metadata",
						'{type}',
						CASE
							WHEN "normalized_token_template_metadata"."metadata" ? 'type' THEN "normalized_token_template_metadata"."metadata"->'type'
							ELSE '"character"'::jsonb
						END,
						true
					),
					'{iconPreset}',
					CASE
						WHEN "normalized_token_template_metadata"."metadata" ? 'iconPreset' THEN "normalized_token_template_metadata"."metadata"->'iconPreset'
						ELSE '"swords"'::jsonb
					END,
					true
				),
				'{inventory}',
				CASE
					WHEN "normalized_token_template_metadata"."metadata" ? 'inventory' THEN "normalized_token_template_metadata"."metadata"->'inventory'
					ELSE '[]'::jsonb
				END,
				true
			),
			'{abilities}',
			CASE
				WHEN "normalized_token_template_metadata"."metadata" ? 'abilities' THEN "normalized_token_template_metadata"."metadata"->'abilities'
				ELSE '[]'::jsonb
			END,
			true
		),
		'{customGroups}',
		CASE
			WHEN "normalized_token_template_metadata"."metadata" ? 'customGroups' THEN "normalized_token_template_metadata"."metadata"->'customGroups'
			ELSE '[]'::jsonb
		END,
		true
	),
	'{extras}',
	CASE
		WHEN jsonb_typeof("normalized_token_template_metadata"."metadata"->'extras') = 'object' THEN jsonb_set(
			jsonb_set(
				"normalized_token_template_metadata"."metadata"->'extras',
				'{notes}',
				CASE
					WHEN ("normalized_token_template_metadata"."metadata"->'extras') ? 'notes' THEN "normalized_token_template_metadata"."metadata"#>'{extras,notes}'
					ELSE '""'::jsonb
				END,
				true
			),
			'{tags}',
			CASE
				WHEN ("normalized_token_template_metadata"."metadata"->'extras') ? 'tags' THEN "normalized_token_template_metadata"."metadata"#>'{extras,tags}'
				ELSE '[]'::jsonb
			END,
			true
		)
		ELSE '{"notes":"","tags":[]}'::jsonb
	END,
	true
)
FROM "normalized_token_template_metadata"
WHERE "token_template"."id" = "normalized_token_template_metadata"."id"
	AND (
		jsonb_typeof("token_template"."metadata") <> 'object'
		OR NOT ("normalized_token_template_metadata"."metadata" ? 'type')
		OR NOT ("normalized_token_template_metadata"."metadata" ? 'iconPreset')
		OR NOT ("normalized_token_template_metadata"."metadata" ? 'inventory')
		OR NOT ("normalized_token_template_metadata"."metadata" ? 'abilities')
		OR NOT ("normalized_token_template_metadata"."metadata" ? 'customGroups')
		OR NOT ("normalized_token_template_metadata"."metadata" ? 'extras')
		OR jsonb_typeof("normalized_token_template_metadata"."metadata"->'extras') <> 'object'
		OR NOT (COALESCE("normalized_token_template_metadata"."metadata"->'extras', '{}'::jsonb) ? 'notes')
		OR NOT (COALESCE("normalized_token_template_metadata"."metadata"->'extras', '{}'::jsonb) ? 'tags')
	);
