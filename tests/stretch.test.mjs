import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const backend = new URL("../lib/", import.meta.url).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(backend) && specifier.startsWith(".") && !/\.\w+$/.test(specifier)) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});

test("route requests accept distinct Karachi pins and block cross-site and oversized requests", async () => {
  const { readRouteRequest } = await import("../lib/server/routing.ts");
  const body = { from: [67.03, 24.86], to: [67.07, 24.91], mode: "walk" };
  const request = (value, headers) => new Request("https://heatgrid.test/api/route", {
    method: "POST", headers: { "Content-Type":"application/json", ...headers }, body: JSON.stringify(value),
  });
  assert.deepEqual(await readRouteRequest(request(body)), { ok: true, data: body });
  const via=[67.04,24.87];
  assert.deepEqual((await readRouteRequest(request({...body,via}))).data.via,via);
  for (const value of [{...body,via:body.from},{...body,via:[0,0]},{ ...body, to: body.from }, { ...body, from: [24.86, 67.03] }, { ...body, unused: "x".repeat(2200) }]) {
    assert.equal((await readRouteRequest(request(value))).error?.status, 400);
  }
  assert.equal((await readRouteRequest(request(body, { origin: "https://other.test" }))).error?.status, 403);
});

test("route adapter uses the fixed road endpoint and preserves fallback errors", async () => {
  const { createRouteProvider } = await import("../lib/server/routing.ts");
  const input = { from: [67.03, 24.86], to: [67.07, 24.91], mode: "road" };
  const getRoute = createRouteProvider(() => "test_key", async (url, init) => {
    assert.equal(url, "https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson");
    assert.deepEqual(JSON.parse(init.body), { coordinates: [input.from, input.to], instructions: false, preference:"shortest" });
    return Response.json({ features: [
      { geometry: { type:"LineString", coordinates:[input.from, input.to] }, properties:{ summary:{ distance:4567, duration:543 } } },
    ] });
  });
  assert.equal((await getRoute(input)).data?.distanceM, 4567);
  assert.equal((await createRouteProvider(() => undefined)(input)).error?.status, 503);
  assert.equal((await createRouteProvider(() => "test_key", async () => new Response(null, {status:429}))(input)).error?.status, 429);
});

test("PDF stock example yields 70 litres per hour and an 80 litre shortfall", async () => {
  const { getStockForecast } = await import("../lib/engine/stock.ts");
  const now = Date.parse("2026-12-24T10:00:00Z");
  const inventory = { stationId:"camp", item:"water_l", qty:200, lowQty:40, trackedSince:"2026-12-24T07:00:00Z", nextSupplyAt:"2026-12-24T14:00:00Z" };
  const use = { stationId:"camp", item:"water_l", kind:"usage", delta:-70 };
  const movements = [{ ...use, at:"2026-12-24T08:30:00Z" }, { ...use, at:"2026-12-24T09:30:00Z" }];
  const forecast = getStockForecast(inventory, movements, now);
  assert.equal(forecast.rate, 70);
  assert.equal(forecast.shortfall, 80);
  assert.equal(forecast.runwayH, 200 / 70);
  assert.equal(getStockForecast(inventory, movements.slice(0, 1), now).shortfall, null);
  assert.equal(getStockForecast({ ...inventory, nextSupplyAt:null }, movements, now).shortfall, null);
});

test("coverage thresholds use eligible stations and rank the PDF candidate by 86.5 points", async () => {
  const { getCoverage } = await import("../lib/engine/coverage.ts");
  const time = "2026-12-24T10:00:00Z";
  const now = Date.parse(time);
  const zone = { id:"zone", centerLat:24.86, centerLng:67.03, eligible:true, pop:85, activity:80, demand:75, siteName:"A", siteLat:24.86, siteLng:67.03 };
  const freshWater = { status:"open", water:true, checkedAt:time, lat:24.861, lng:67.03 };
  assert.equal(getCoverage([zone], [freshWater], time, now).cells[0].classification, "good");
  assert.equal(getCoverage([zone], [{ ...freshWater, lat:24.867 }], time, now).cells[0].classification, "limited");
  const result = getCoverage([zone], [{ ...freshWater, status:"closed" }], time, now);
  assert.equal(result.cells[0].classification, "shortage");
  assert.equal(result.candidates[0].score, 86.5);
});

test("Karachi forecasts validate partial hourly and daily models alongside current conditions", async () => {
  const { createWeatherReader } = await import("../lib/server/weather.ts");
  const observed = Date.parse("2026-12-24T10:00:00.000Z");
  const second = observed / 1000;
  const fetchWeather = async (url) => {
    assert.equal(new URL(url).searchParams.get("forecast_days"), "4");
    return Response.json({
      current: { time: second, temperature_2m: 35, relative_humidity_2m: 55 },
      hourly: { time: [second, second + 3600, "bad"], temperature_2m: [35, 36, 38], relative_humidity_2m: [55, 121] },
      daily: { time: [second, second + 86400], temperature_2m_min: [24, 39], temperature_2m_max: [36, 35] },
    });
  };
  const result = await createWeatherReader(fetchWeather, () => observed)();
  assert.equal(result.data?.tempC, 35);
  assert.deepEqual(result.data?.hourly?.map(({ rhPct }) => rhPct), [55, null]);
  assert.deepEqual(result.data?.daily?.map(({ minC, maxC }) => [minC, maxC]), [[24, 36]]);
});

test("Saddar walking and driving samples keep street vertices and separate snapped endpoints", async () => {
  const { developmentSampleTrip: walk, developmentSampleRoadTrip: road } = await import("../lib/fixtures/development.ts");
  const { getRouteProximity } = await import("../lib/engine/trip.ts");
  const { createRouteProvider } = await import("../lib/server/routing.ts");
  for (const [sample, profile] of [[walk, "foot-walking"], [road, "driving-car"]]) {
    const { route, request } = sample;
    assert.equal(route.source, "demo");
    assert.equal(route.profile, profile);
    const line = route.geometry.coordinates;
    assert.ok(line.length > 10);
    assert.notDeepEqual(line[0], request.from);
    assert.notDeepEqual(line.at(-1), request.to);
    for (const [lng, lat] of line) {
      assert.ok(lng > 67 && lng < 67.1 && lat > 24.8 && lat < 24.9);
    }
    const near = getRouteProximity({ lng: 67.029, lat: 24.862 }, line);
    assert.ok(near.offsetM < 300 && near.distanceAlongM < route.distanceM);
    const getRoute = createRouteProvider(() => "test", async (url, init) => {
      assert.ok(url.endsWith("/" + profile + "/geojson"));
      assert.deepEqual(JSON.parse(init.body).coordinates, [request.from, request.to]);
      return Response.json({ features: [{
        geometry: route.geometry,
        properties: { summary: { distance: route.distanceM, duration: route.durationS } },
      }] });
    });
    const result = await getRoute(request);
    assert.deepEqual(result.data?.geometry.coordinates, line);
  }
  assert.notDeepEqual(walk.route.geometry, road.route.geometry);
});

test("ordered A, water and B are sent together for shortest routing and measured against the direct trip", async()=>{
 const {createRouteProvider}=await import("../lib/server/routing.ts");
 const {saddarVia}=await import("../lib/fixtures/saddarVia.ts");
 const {developmentSampleRoadTrip:road,developmentSampleTrip:walk}=await import("../lib/fixtures/development.ts");
 const {compareDetour,rankDetours}=await import("../lib/engine/detours.ts");
 const {getRouteProximity}=await import("../lib/engine/trip.ts");
 const via=[67.029,24.862];
 const comparisons=[];
 for(const sample of [road,walk]){
 const fixture=saddarVia[sample.request.mode];
 const provider=createRouteProvider(()=>"fixture",async(_,init)=>{
 const request=JSON.parse(init.body);
 assert.deepEqual(request.coordinates,[sample.request.from,via,sample.request.to]);
 assert.equal(request.preference,"shortest");
 const points=fixture.geometry.coordinates;
 const index=points.findIndex(([x,y])=>Math.hypot(x-via[0],y-via[1])<0.0002);
 const segment={distance:fixture.distanceM/2,duration:fixture.durationS/2};
 return Response.json({features:[{geometry:fixture.geometry,properties:{way_points:[0,index,points.length-1],segments:[segment,segment],summary:{distance:fixture.distanceM,duration:fixture.durationS}}}]})
 });
 const result=await provider({...sample.request,via});
 assert.equal(result.ok,true);
 const line=result.data.geometry.coordinates;
 assert.ok(line.length>10);
 assert.ok(getRouteProximity({lng:via[0],lat:via[1]},line).offsetM<15);
 assert.deepEqual(line.at(-1),sample.route.geometry.coordinates.at(-1));
 const diff=compareDetour(sample.route,result.data);
 comparisons.push(diff);
 assert.equal(Math.round(diff.extraM),sample===road?270:0);
 assert.equal(Math.round(diff.extraS*10),sample===road?355:0);
 }
 const tie={extraM:0,extraS:10};
 assert.deepEqual(rankDetours([comparisons[0],tie,comparisons[1]]),[comparisons[1],tie,comparisons[0]]);
});

test("provider verifies the actual snapped intermediate index and both road legs",async()=>{
 const {createRouteProvider}=await import("../lib/server/routing.ts");
 const {compareDetour,rankDetours}=await import("../lib/engine/detours.ts");
 const from=[67.02,24.86],via=[67.029,24.862],to=[67.05,24.87];
 const properties={summary:{distance:3100,duration:260},way_points:[0,1,3],segments:[{distance:1200,duration:130},{distance:1900,duration:130}]};
 const get=createRouteProvider(()=>"test",async()=>Response.json({features:[{geometry:{type:"LineString",coordinates:[from,via,[67.04,24.86],to]},properties}]}));
 const input={mode:"road",from,via,to};
 const {data}=await get(input);
 assert.equal(data.waypoint.index,1);
 assert.equal(data.waypoint.legs[1].distanceM,1900);
 assert.deepEqual(compareDetour({distanceM:2500,durationS:240},data),{extraM:600,extraS:20,percent:24});
 assert.equal(compareDetour({distanceM:0,durationS:0},data).percent,null);
 assert.equal(rankDetours([20,4].map(age=>({age,extraM:5,extraS:2})))[0].age,4);
 for(const bad of [[0,2,3],[0,3,3],[1,0,3],[0,1],null]){
  properties.way_points=bad;
  assert.equal((await get(input)).error.code,"no_route");
 }
 properties.way_points=[0,1,3];
 properties.segments[1].distance=500;
 assert.equal((await get(input)).error.code,"no_route");
 properties.segments=[];
 assert.equal((await get(input)).error.code,"no_route");
});

test("normalized loopback route requests must match the browser host and port",async()=>{
 const {readRouteRequest}=await import("../lib/server/routing.ts");
 const local=site=>new Request("http://localhost:3003/api/route",{method:"POST",headers:{
   "content-type":"application/json",host:"127.0.0.1:3003",origin:"http://127.0.0.1:3003","sec-fetch-site":site
 },body:JSON.stringify({from:[67.03,24.86],to:[67.07,24.91],mode:"walk"})});
 assert.equal((await readRouteRequest(local("same-origin"))).ok,true);
 assert.equal((await readRouteRequest(local("cross-site"))).error.status,403);
});
