begin;

-- Existing snapshots upgrade on the next successful save. Unversioned clients
-- may still write a complete legacy document during the rollout.
alter table public.learner_profiles
  add constraint learner_profile_shape check ((
    (not (profile ? 'schemaVersion') or profile->'schemaVersion' = '1'::jsonb)
    and profile->>'lang' in ('uz', 'uz-cyrl', 'ru')
    and jsonb_typeof(profile->'name') = 'string'
    and jsonb_typeof(profile->'dark') = 'boolean'
    and jsonb_typeof(profile->'goal') = 'number'
    and profile->>'goal' ~ '^[1-9][0-9]*$'
    and jsonb_typeof(profile->'completed') = 'number'
    and profile->>'completed' ~ '^(0|[1-9][0-9]*)$'
    and jsonb_typeof(profile->'saved') = 'array'
    and jsonb_typeof(profile->'mistakeIds') = 'array'
    and jsonb_typeof(profile->'daily') = 'object'
    and jsonb_typeof(profile#>'{daily,date}') = 'string'
    and jsonb_typeof(profile#>'{daily,ids}') = 'array'
    and not (profile @? '$.latest.* ? (@.type() != "boolean")')
    and not (profile @? '$.saved[*] ? (@.type() != "number")')
    and not (profile @? '$.mistakeIds[*] ? (@.type() != "number")')
    and not (profile @? '$.daily.ids[*] ? (@.type() != "number")')
    and not (profile @? '$.attempts[*] ? (
      @.type() != "object" ||
      !(exists (@.at)) || @.at.type() != "number" ||
      !(exists (@.mode)) || @.mode.type() != "string" ||
      !(exists (@.score)) || @.score.type() != "number" ||
      !(exists (@.total)) || @.total.type() != "number" ||
      @.score < 0 || @.score > @.total
    )')
    and (not (profile ? 'collapsed') or jsonb_typeof(profile->'collapsed') = 'boolean')
    and (not (profile ? 'reading') or (
      jsonb_typeof(profile#>'{reading,done}') = 'array'
      and jsonb_typeof(profile#>'{reading,positions}') = 'object'))
    and (not (profile ? 'ticketResults') or jsonb_typeof(profile->'ticketResults') = 'object')
    and (not (profile ? 'bankDrafts') or jsonb_typeof(profile->'bankDrafts') = 'object')
    and (not (profile ? 'mixedDrafts') or jsonb_typeof(profile->'mixedDrafts') = 'object')
    and (not (profile ? 'topicDrafts') or jsonb_typeof(profile->'topicDrafts') = 'array')
    and (not (profile ? 'savedTickets') or jsonb_typeof(profile->'savedTickets') = 'array')
    and (not (profile ? 'imports') or jsonb_typeof(profile->'imports') = 'array')
    and not (profile @? '$.imports[*] ? (@.type() != "string")')
    and not (profile @? '$.savedTickets[*] ? (@.type() != "number")')
  ) is true) not valid;

commit;
