import gateway, { AdmissionDO as Admission, RoomDO } from '../gateway.mjs';

export { RoomDO };

export class AdmissionDO extends Admission {
  now() { return this.testNow ?? super.now(); }

  setTestTime(now) {
    this.testNow = now;
    return this.alarm();
  }

  containsTestValue(value) {
    const leases = JSON.stringify(this.sql.exec('SELECT * FROM lease').toArray());
    const creates = JSON.stringify(this.sql.exec('SELECT * FROM creation').toArray());
    return leases.includes(value) || creates.includes(value);
  }
}

export default {
  async fetch(request, env) {
    // Only this test entry point exposes privileged controls, on a disposable namespace.
    const url = new URL(request.url);
    if (url.hostname !== '127.0.0.1' || request.method !== 'POST' || !url.pathname.startsWith('/test/')) {
      return gateway.fetch(request, env);
    }
    const admission = env.ADMISSION.getByName('admission-v1');
    const { value } = await request.json();
    if (url.pathname === '/test/time') await admission.setTestTime(value);
    else if (url.pathname === '/test/mode') await admission.setMode(value);
    else if (url.pathname === '/test/contains') return Response.json(await admission.containsTestValue(value));
    else return new Response(null, { status: 404 });
    return new Response(null, { status: 204 });
  },
};
