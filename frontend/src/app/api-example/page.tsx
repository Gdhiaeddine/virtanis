'use client';

import { useEffect, useState } from 'react';
import { api, type AuthMeResponse, type DomainCheckResponse, type HealthCheckResponse } from '../../lib/api-client';

export default function ApiExample() {
  const [user, setUser] = useState<AuthMeResponse | null>(null);
  const [domain, setDomain] = useState<DomainCheckResponse | null>(null);
  const [health, setHealth] = useState<HealthCheckResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const [me, dom, hlth] = await Promise.all([
          api.me(),
          api.checkDomain('example.com'),
          api.health(),
        ]);
        setUser(me);
        setDomain(dom);
        setHealth(hlth);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Unknown error');
      }
    }
    load();
  }, []);

  return (
    <div className="p-8 max-w-4xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Typed API Contract Demo</h1>
      
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-lg border p-4 bg-gray-50">
          <h2 className="font-semibold mb-2">Auth /me</h2>
          <pre className="text-sm whitespace-pre-wrap">{JSON.stringify(user, null, 2)}</pre>
        </div>
        
        <div className="rounded-lg border p-4 bg-gray-50">
          <h2 className="font-semibold mb-2">Domain Check</h2>
          <pre className="text-sm whitespace-pre-wrap">{JSON.stringify(domain, null, 2)}</pre>
        </div>
        
        <div className="rounded-lg border p-4 bg-gray-50">
          <h2 className="font-semibold mb-2">Health Check</h2>
          <pre className="text-sm whitespace-pre-wrap">{JSON.stringify(health, null, 2)}</pre>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
          Error: {error}
        </div>
      )}
    </div>
  );
}