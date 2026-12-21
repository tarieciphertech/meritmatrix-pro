import http from 'k6/http';
import { check, sleep } from 'k6';

const baseUrl = (__ENV.API_BASE_URL || 'http://localhost:8000').replace(/\/$/, '');
const token = __ENV.AUTH_TOKEN || '';
const query = encodeURIComponent(__ENV.SCHOOL_QUERY || '');

export const options = {
  stages: [
    { duration: '30s', target: 5 },
    { duration: '60s', target: 10 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<750'],
  },
};

export default function () {
  const response = http.get(
    `${baseUrl}/api/v1/schools/search?q=${query}&limit=20&offset=0`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      tags: { endpoint: 'schools-search' },
    },
  );

  check(response, {
    'school search returns 200': (r) => r.status === 200,
    'response has items array': (r) => {
      try { return Array.isArray(r.json('items')); } catch (_) { return false; }
    },
    'response has pagination metadata': (r) => {
      try {
        const body = r.json();
        return Number.isInteger(body.total) &&
          Number.isInteger(body.limit) &&
          Number.isInteger(body.offset) &&
          typeof body.has_more === 'boolean';
      } catch (_) { return false; }
    },
    'selector items are lightweight': (r) => {
      try {
        const items = r.json('items');
        return items.every((item) =>
          Object.keys(item).sort().join(',') === 'id,name'
        );
      } catch (_) { return false; }
    },
  });

  sleep(1);
}
