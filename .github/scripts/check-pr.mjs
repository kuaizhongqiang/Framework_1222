#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

function fail(message) {
  console.error('[FAIL] pr-policy: ' + message);
  process.exit(1);
}

const eventPath = process.env.GITHUB_EVENT_PATH;
if (!eventPath) fail('GITHUB_EVENT_PATH is not set (this check runs on pull_request events)');

let event;
try {
  event = JSON.parse(readFileSync(eventPath, 'utf8'));
} catch (error) {
  fail('cannot read event payload: ' + error.message);
}

const pr = event.pull_request;
if (!pr) fail('event has no pull_request payload');
const body = pr.body || '';
const repo = process.env.GITHUB_REPOSITORY || (event.repository && event.repository.full_name);
if (!repo) fail('repository name is not available');

const closingPattern = /(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#([0-9]+)/gi;
const numbers = [...new Set([...body.matchAll(closingPattern)].map((match) => match[1]))];
if (numbers.length === 0) {
  fail('PR body must link at least one issue with a closing keyword, for example: Closes #12');
}

for (const number of numbers) {
  let output;
  try {
    output = execFileSync(
      'gh',
      ['issue', 'view', number, '--repo', repo, '--json', 'number,state,labels,milestone,url'],
      { encoding: 'utf8' },
    );
  } catch (error) {
    fail('cannot read linked issue #' + number + ': ' + (error.stderr ? String(error.stderr).trim() : error.message));
  }
  let issue;
  try {
    issue = JSON.parse(output);
  } catch (error) {
    fail('invalid JSON from gh for issue #' + number);
  }
  const labels = (issue.labels || []).map((label) => (typeof label === 'string' ? label : label.name));
  const typeLabels = labels.filter((name) => name && name.startsWith('type/'));
  if (typeLabels.length === 0) {
    fail('linked issue #' + number + ' needs at least one type/* label');
  }
  if (!issue.milestone || !issue.milestone.title) {
    fail('linked issue #' + number + ' needs a milestone');
  }
  console.log('[OK] linked issue #' + number + ': ' + typeLabels.join(', ') + '; milestone=' + issue.milestone.title);
}

console.log('[OK] pr-policy: passed (' + numbers.length + ' linked issue(s))');
