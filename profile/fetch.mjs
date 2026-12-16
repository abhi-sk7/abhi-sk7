import { readFile, writeFile, mkdir } from 'node:fs/promises';

const token = process.env.GITHUB_TOKEN;
if (!token) { console.log('No GITHUB_TOKEN: skipping fetch.'); process.exit(0); }
const config = JSON.parse(await readFile('profile/config.json', 'utf8'));
const login = config.username.startsWith('YOUR_') ? process.env.GITHUB_REPOSITORY_OWNER : config.username;
if (!login) { console.log('Set "username" in profile/config.json.'); process.exit(0); }

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
  return json.data;
}

const { user } = await gql(`query($login:String!){ user(login:$login){
  followers{totalCount}
  contributionsCollection{
    totalCommitContributions totalPullRequestContributions totalIssueContributions
    contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount contributionLevel } } }
  }
}}`, { login });

let cursor = null, stars = 0, repos = 0;
const languages = {};
do {
  const page = (await gql(`query($login:String!,$cursor:String){ user(login:$login){
    repositories(first:100, after:$cursor, ownerAffiliations:OWNER, privacy:PUBLIC, isFork:false){
      totalCount pageInfo{hasNextPage endCursor}
      nodes{ stargazerCount languages(first:20){ edges{ size node{name} } } }
    }}}`, { login, cursor })).user.repositories;
  repos = page.totalCount;
  for (const r of page.nodes) {
    stars += r.stargazerCount;
    for (const e of r.languages.edges) languages[e.node.name] = (languages[e.node.name] ?? 0) + e.size;
  }
  cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
} while (cursor);

const c = user.contributionsCollection;
const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
await mkdir('profile/data', { recursive: true });
await writeFile('profile/data/github.json', JSON.stringify({
  commits: c.totalCommitContributions, prs: c.totalPullRequestContributions, issues: c.totalIssueContributions,
  stars, repos, followers: user.followers.totalCount, languages,
  total: c.contributionCalendar.totalContributions,
  days: c.contributionCalendar.weeks.flatMap(w => w.contributionDays)
    .map(d => ({ date: d.date, count: d.contributionCount, level: LEVEL[d.contributionLevel] })),
}, null, 2));
console.log(`Saved data for ${login}.`);
