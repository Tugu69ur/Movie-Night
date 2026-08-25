/**
 * Shows what the database actually contains, and what each caller can see through RLS.
 *
 * This is the "look at it" tool: `pnpm db:inspect`. It boots the schema from the checked-in
 * migrations, applies the seed, then reports tables and their RLS state, the indexes the
 * Phase 1 brief requires by name, storage buckets, and a side-by-side of what anon, a signed-in
 * viewer and an admin each see.
 *
 * It needs no Docker. Once Docker is installed, `pnpm db:start` gives you Supabase Studio at
 * http://localhost:54323, which shows the same thing with a UI and lets you click around.
 */

import { createSeededDb, as, ansi, ADMIN_ID, VIEWER_ID } from "./lib/local-db.mjs";

const { green, red, yellow, dim, bold, reset } = ansi;

/** Indexes the Phase 1 brief calls out explicitly, by the column list they must cover. */
const REQUIRED_INDEXES = [
  { table: "films", columns: "slug", why: "brief: index on films.slug" },
  { table: "films", columns: "status, published_at", why: "brief: films.status + published_at" },
  { table: "categories", columns: "slug", why: "brief: index on categories.slug" },
  {
    table: "film_categories",
    columns: "category_id, position",
    why: "brief: film_categories(category_id, position)",
  },
];

function heading(text) {
  console.log(`\n${bold}${text}${reset}`);
}

function row(cells, widths) {
  console.log("  " + cells.map((c, i) => String(c).padEnd(widths[i])).join(""));
}

async function main() {
  console.log(`${dim}Booting Postgres from supabase/migrations …${reset}`);
  const db = await createSeededDb();

  // ---------------------------------------------------------------- tables + RLS
  heading("Tables, RLS and policies");

  const tables = await db.query(`
    select c.relname as table_name,
           c.relrowsecurity as rls_enabled,
           (select count(*) from pg_policy p where p.polrelid = c.oid)::int as policies,
           (select n_live_tup from pg_stat_user_tables s where s.relid = c.oid) as approx_rows
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r'
     order by c.relname
  `);

  row(["TABLE", "RLS", "POLICIES", "ROWS"], [22, 8, 11, 6]);
  for (const t of tables.rows) {
    const counted = await db.query(`select count(*)::int as n from public.${t.table_name}`);
    const rls = t.rls_enabled ? `${green}on${reset} ` : `${red}OFF${reset}`;
    const policyCell = t.policies === 0 ? `${yellow}${t.policies}${reset}` : String(t.policies);
    row([t.table_name, rls, policyCell, counted.rows[0].n], [22, 8 + 9, 11 + 9, 6]);
  }

  const unprotected = tables.rows.filter((t) => !t.rls_enabled);
  console.log(
    unprotected.length === 0
      ? `  ${dim}every table in public has RLS enabled${reset}`
      : `  ${red}RLS missing on: ${unprotected.map((t) => t.table_name).join(", ")}${reset}`,
  );

  // ---------------------------------------------------------------- indexes
  heading("Indexes required by the Phase 1 brief");

  const indexes = await db.query(`
    select tablename as table_name, indexname as index_name, indexdef
      from pg_indexes
     where schemaname = 'public'
     order by tablename, indexname
  `);

  for (const req of REQUIRED_INDEXES) {
    const wanted = req.columns.split(",").map((c) => c.trim());
    const match = indexes.rows.find((i) => {
      if (i.table_name !== req.table) return false;
      const cols = i.indexdef.slice(i.indexdef.indexOf("(") + 1, i.indexdef.lastIndexOf(")"));
      const actual = cols
        .split(",")
        // `position` is a reserved word, so Postgres reports it quoted. Strip the quotes
        // before comparing or the index reads as missing when it is present.
        .map((c) => c.trim().split(" ")[0].replaceAll('"', ""));
      return wanted.every((w, idx) => actual[idx] === w);
    });
    const mark = match ? `${green}PRESENT${reset}` : `${red}MISSING${reset}`;
    console.log(`  ${mark}  ${req.table}(${req.columns})`);
    console.log(`           ${dim}${match ? match.index_name : req.why}${reset}`);
  }

  console.log(`\n  ${dim}all indexes on public (${indexes.rows.length}):${reset}`);
  for (const i of indexes.rows) {
    console.log(`    ${dim}${i.table_name}.${i.index_name}${reset}`);
  }

  // ---------------------------------------------------------------- storage
  heading("Storage buckets");
  const buckets = await db.query("select id, public from storage.buckets order by id");
  for (const b of buckets.rows) {
    console.log(`  ${b.id.padEnd(12)} ${b.public ? "public read" : "private"}`);
  }
  const storagePolicies = await db.query(`
    select polname from pg_policy
     where polrelid = 'storage.objects'::regclass order by polname
  `);
  console.log(`  ${dim}${storagePolicies.rows.length} policies on storage.objects${reset}`);

  // ---------------------------------------------------------------- visibility
  heading("What each caller sees");

  const lenses = [
    ["service_role", null, null],
    ["anon", "anon", null],
    ["viewer", "authenticated", VIEWER_ID],
    ["admin", "authenticated", ADMIN_ID],
  ];

  // A caller with no table grant at all gets a hard 42501 rather than an empty result.
  // That is intentional for anon on the private tables, so report it rather than crash.
  const countFor = async (role, userId, sql) => {
    try {
      if (role === null) return (await db.query(sql)).rows[0].n;
      return (await as(db, role, userId, () => db.query(sql))).rows[0].n;
    } catch (error) {
      const code = error?.cause?.code ?? error?.code;
      if (code === "42501") return "denied";
      throw error;
    }
  };

  row(["CALLER", "films", "categories", "film_cats", "progress"], [16, 9, 14, 13, 9]);
  for (const [label, role, userId] of lenses) {
    const films = await countFor(role, userId, "select count(*)::int as n from public.films");
    const cats = await countFor(role, userId, "select count(*)::int as n from public.categories");
    const fc = await countFor(
      role,
      userId,
      "select count(*)::int as n from public.film_categories",
    );
    const wp = await countFor(role, userId, "select count(*)::int as n from public.watch_progress");
    row([label, films, cats, fc, wp], [16, 9, 14, 13, 9]);
  }

  console.log(
    `\n  ${dim}anon and viewer see 12 of 14 films: the two drafts are filtered by policy.${reset}`,
  );
  console.log(
    `  ${dim}watch_progress is private per user, so only the seeded viewer sees rows.${reset}`,
  );
  console.log(
    `  ${dim}"denied" means the role holds no grant at all on that table, which is why the${reset}`,
  );
  console.log(
    `  ${dim}web app must not query continue-watching while signed out (Phase 3).${reset}`,
  );

  // ---------------------------------------------------------------- catalogue
  heading("Catalogue (as anon)");

  const catalogue = await as(db, "anon", null, () =>
    db.query(`
      select c.name as category,
             count(fc.film_id)::int as films,
             string_agg(f.title, ', ' order by fc.position) as titles
        from public.categories c
        left join public.film_categories fc on fc.category_id = c.id
        left join public.films f on f.id = fc.film_id
       group by c.id, c.name, c.sort_order
       order by c.sort_order
    `),
  );

  for (const c of catalogue.rows) {
    console.log(`  ${bold}${c.category}${reset} ${dim}(${c.films})${reset}`);
    console.log(`    ${dim}${c.titles ?? "—"}${reset}`);
  }

  const drafts = await db.query(
    "select title from public.films where status = 'draft' order by title",
  );
  console.log(
    `\n  ${dim}hidden from the above: ${drafts.rows.map((d) => d.title).join(", ")}${reset}`,
  );

  await db.close();
  console.log();
}

main().catch((error) => {
  console.error(`${red}inspect failed${reset}`, error);
  process.exitCode = 1;
});
