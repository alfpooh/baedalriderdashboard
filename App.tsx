import React, { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  Clock4,
  Flame,
  MapPin,
  Menu,
  Route,
  ShieldCheck,
  Truck,
  UserRound,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./components/ui/card";
import { cn } from "./lib/utils";

type OrderStage =
  | "Received"
  | "Cooking"
  | "Ready"
  | "Assigned"
  | "Pickup"
  | "On-Route"
  | "Delivered";

type RiderState = "Idle" | "En Route" | "Delivering" | "Break";

type Order = {
  id: string;
  restaurant: string;
  items: number;
  zone: string;
  stage: OrderStage;
  prepMinutes: number;
  waitMinutes: number;
  assignedRiderId?: string;
  customerEtaMin: number;
  openedAt: string;
};

type Rider = {
  id: string;
  name: string;
  state: RiderState;
  zone: string;
  vehicle: "Bike" | "Scooter" | "Car";
  lastPingMin: number;
  onHandOrders: number;
};

type IssueSeverity = "Low" | "Medium" | "High" | "Critical";

type Issue = {
  id: string;
  title: string;
  source: string;
  severity: IssueSeverity;
  owner: string;
  openedMinAgo: number;
  status: "Open" | "Watching" | "Resolved";
};

const pipeline: OrderStage[] = [
  "Received",
  "Cooking",
  "Ready",
  "Assigned",
  "Pickup",
  "On-Route",
  "Delivered",
];

const initialOrders: Order[] = [
  {
    id: "ORD-4821",
    restaurant: "Spice Route Kitchen",
    items: 5,
    zone: "Downtown",
    stage: "Ready",
    prepMinutes: 18,
    waitMinutes: 4,
    customerEtaMin: 22,
    openedAt: "2026-02-05T02:30:00Z",
  },
  {
    id: "ORD-4822",
    restaurant: "Green Bowl",
    items: 3,
    zone: "Waterfront",
    stage: "Assigned",
    assignedRiderId: "RD-14",
    prepMinutes: 14,
    waitMinutes: 7,
    customerEtaMin: 18,
    openedAt: "2026-02-05T02:35:00Z",
  },
  {
    id: "ORD-4823",
    restaurant: "Pizza Nova",
    items: 2,
    zone: "Midtown",
    stage: "Cooking",
    prepMinutes: 9,
    waitMinutes: 0,
    customerEtaMin: 32,
    openedAt: "2026-02-05T02:36:00Z",
  },
  {
    id: "ORD-4824",
    restaurant: "Pho District",
    items: 4,
    zone: "Midtown",
    stage: "On-Route",
    assignedRiderId: "RD-08",
    prepMinutes: 16,
    waitMinutes: 2,
    customerEtaMin: 9,
    openedAt: "2026-02-05T02:18:00Z",
  },
  {
    id: "ORD-4825",
    restaurant: "Curry Leaf",
    items: 6,
    zone: "Harbor",
    stage: "Pickup",
    assignedRiderId: "RD-22",
    prepMinutes: 20,
    waitMinutes: 5,
    customerEtaMin: 28,
    openedAt: "2026-02-05T02:28:00Z",
  },
  {
    id: "ORD-4826",
    restaurant: "Sunrise Deli",
    items: 3,
    zone: "Downtown",
    stage: "Received",
    prepMinutes: 0,
    waitMinutes: 0,
    customerEtaMin: 35,
    openedAt: "2026-02-05T02:40:00Z",
  },
];

const initialRiders: Rider[] = [
  {
    id: "RD-08",
    name: "Sasha I.",
    state: "Delivering",
    zone: "Midtown",
    vehicle: "Bike",
    lastPingMin: 3,
    onHandOrders: 1,
  },
  {
    id: "RD-14",
    name: "Luis M.",
    state: "En Route",
    zone: "Waterfront",
    vehicle: "Scooter",
    lastPingMin: 2,
    onHandOrders: 0,
  },
  {
    id: "RD-22",
    name: "Priya K.",
    state: "Delivering",
    zone: "Harbor",
    vehicle: "Bike",
    lastPingMin: 1,
    onHandOrders: 1,
  },
  {
    id: "RD-31",
    name: "Mina L.",
    state: "Idle",
    zone: "Downtown",
    vehicle: "Car",
    lastPingMin: 5,
    onHandOrders: 0,
  },
  {
    id: "RD-33",
    name: "Kai P.",
    state: "Idle",
    zone: "Midtown",
    vehicle: "Bike",
    lastPingMin: 4,
    onHandOrders: 0,
  },
];

const initialIssues: Issue[] = [
  {
    id: "INC-104",
    title: "Prep over SLA (22m) — Spice Route Kitchen",
    source: "Kitchen",
    severity: "High",
    owner: "Ops · Sam",
    openedMinAgo: 12,
    status: "Open",
  },
  {
    id: "INC-105",
    title: "Rider idle 14m in Midtown",
    source: "Rider RD-33",
    severity: "Medium",
    owner: "Dispatch · Mina",
    openedMinAgo: 9,
    status: "Watching",
  },
  {
    id: "INC-106",
    title: "Customer address change — ORD-4824",
    source: "Customer",
    severity: "Low",
    owner: "Support · Lee",
    openedMinAgo: 6,
    status: "Open",
  },
];

const stageColors: Record<OrderStage, string> = {
  "Received": "bg-slate-800/60 text-slate-100",
  "Cooking": "bg-amber-500/15 text-amber-200 border border-amber-500/40",
  "Ready": "bg-emerald-500/15 text-emerald-200 border border-emerald-500/40",
  "Assigned": "bg-blue-500/15 text-blue-200 border border-blue-500/40",
  "Pickup": "bg-cyan-500/15 text-cyan-100 border border-cyan-500/40",
  "On-Route": "bg-indigo-500/15 text-indigo-100 border border-indigo-500/40",
  "Delivered": "bg-slate-700 text-slate-300",
};

const severityColors: Record<IssueSeverity, string> = {
  Low: "bg-slate-700 text-slate-100",
  Medium: "bg-amber-500/20 text-amber-100 border border-amber-400/30",
  High: "bg-orange-500/20 text-orange-100 border border-orange-400/30",
  Critical: "bg-red-600/20 text-red-100 border border-red-500/40",
};

const nextStage = (stage: OrderStage): OrderStage => {
  const idx = pipeline.indexOf(stage);
  return pipeline[Math.min(idx + 1, pipeline.length - 1)];
};

const formatMinutes = (min: number) => `${min}m`;

const summaryCards = [
  { label: "Orders in flight", icon: Flame },
  { label: "Riders active", icon: Truck },
  { label: "Assignment latency", icon: Clock4 },
  { label: "Issues open", icon: AlertTriangle },
];

const PageTabs: React.FC<{
  active: string;
  onChange: (value: string) => void;
}> = ({ active, onChange }) => {
  const tabs = [
    { id: "command", label: "Command Center" },
    { id: "dispatch", label: "Dispatch Board" },
    { id: "issues", label: "Issues Desk" },
    { id: "metrics", label: "Macro Metrics" },
  ];
  return (
    <div className="flex gap-2 text-sm">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onChange(tab.id)}
          className={cn(
            "px-3 py-2 rounded-md transition-all border border-slate-700/60",
            active === tab.id
              ? "bg-slate-800 text-white shadow-lg shadow-emerald-500/10 border-emerald-500/50"
              : "text-slate-400 hover:text-white hover:border-slate-500/60"
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
};

const StageChip: React.FC<{ stage: OrderStage }> = ({ stage }) => (
  <span
    className={cn(
      "inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wide border border-transparent",
      stageColors[stage]
    )}
  >
    {stage}
  </span>
);

const SeverityChip: React.FC<{ severity: IssueSeverity }> = ({ severity }) => (
  <span
    className={cn(
      "inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wide border border-transparent",
      severityColors[severity]
    )}
  >
    {severity}
  </span>
);

const Spark: React.FC<{ values: number[]; color?: string }> = ({
  values,
  color = "#36D399",
}) => {
  const max = Math.max(...values, 1);
  const points = values
    .map((v, i) => `${i * 12},${30 - (v / max) * 30}`)
    .join(" ");
  return (
    <svg viewBox="0 0 120 30" className="w-full h-8">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
};

const App: React.FC = () => {
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [riders, setRiders] = useState<Rider[]>(initialRiders);
  const [issues, setIssues] = useState<Issue[]>(initialIssues);
  const [page, setPage] = useState<"command" | "dispatch" | "issues" | "metrics">(
    "command"
  );

  const stats = useMemo(() => {
    const inFlight = orders.filter((o) => o.stage !== "Delivered").length;
    const activeRiders = riders.filter((r) => r.state !== "Break").length;
    const assignmentLatencies = orders
      .filter((o) => ["Ready", "Assigned", "Pickup"].includes(o.stage))
      .map((o) => o.waitMinutes);
    const avgLatency =
      assignmentLatencies.reduce((a, b) => a + b, 0) /
      Math.max(assignmentLatencies.length, 1);
    return {
      inFlight,
      activeRiders,
      avgLatency: Math.round(avgLatency),
      openIssues: issues.filter((i) => i.status !== "Resolved").length,
    };
  }, [orders, riders, issues]);

  const assignRider = (orderId: string) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              assignedRiderId:
                o.assignedRiderId ||
                riders.find((r) => r.zone === o.zone && r.state === "Idle")?.id ||
                riders.find((r) => r.state === "Idle")?.id,
              stage: "Assigned",
              waitMinutes: o.waitMinutes + 2,
            }
          : o
      )
    );
    setRiders((prev) =>
      prev.map((r) =>
        r.state === "Idle"
          ? { ...r, state: "En Route", onHandOrders: r.onHandOrders + 1 }
          : r
      )
    );
  };

  const advanceOrder = (orderId: string) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              stage: o.stage === "Delivered" ? o.stage : nextStage(o.stage),
            }
          : o
      )
    );
  };

  const resolveIssue = (issueId: string) => {
    setIssues((prev) =>
      prev.map((i) => (i.id === issueId ? { ...i, status: "Resolved" } : i))
    );
  };

  const ordersByStage = useMemo(() => {
    const grouped: Record<OrderStage, Order[]> = {
      Received: [],
      Cooking: [],
      Ready: [],
      Assigned: [],
      Pickup: [],
      "On-Route": [],
      Delivered: [],
    };
    orders.forEach((o) => grouped[o.stage].push(o));
    return grouped;
  }, [orders]);

  return (
    <div className="min-h-screen bg-[#0b1220] text-slate-100 flex">
      <aside className="hidden md:flex flex-col w-60 border-r border-slate-800/70 bg-[#0f1629]">
        <div className="px-5 h-16 flex items-center gap-2 border-b border-slate-800/70">
          <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-200 font-semibold">
            R
          </div>
          <div>
            <p className="text-sm text-slate-300">RiderOps</p>
            <p className="text-xs text-slate-500">Control Tower</p>
          </div>
        </div>
        <nav className="flex-1 px-4 py-4 space-y-1 text-sm">
          {[
            { id: "command", label: "Command Center", count: stats.inFlight },
            { id: "dispatch", label: "Dispatch Board", count: stats.activeRiders },
            { id: "issues", label: "Issues Desk", count: stats.openIssues },
            { id: "metrics", label: "Macro Metrics", count: 8 },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setPage(item.id as any)}
              className={cn(
                "w-full flex items-center justify-between px-3 py-2 rounded-md border border-transparent",
                page === item.id
                  ? "bg-slate-800 text-white border-emerald-500/50"
                  : "text-slate-400 hover:text-white hover:border-slate-700/80"
              )}
            >
              <span>{item.label}</span>
              <span className="text-[11px] px-2 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700">
                {item.count}
              </span>
            </button>
          ))}
        </nav>
        <div className="p-4 border-t border-slate-800/70 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Auto-assign</span>
            <span className="text-emerald-300">ON</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            SLA watch enabled
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <header className="sticky top-0 z-40 backdrop-blur bg-[#0b1220]/80 border-b border-slate-800/70">
          <div className="px-4 md:px-6 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 md:hidden">
              <Button variant="ghost" size="icon" className="border border-slate-800">
                <Menu className="w-5 h-5" />
              </Button>
              <span className="font-semibold">RiderOps</span>
            </div>
            <PageTabs active={page} onChange={(v) => setPage(v as any)} />
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                className="text-slate-400 hover:text-white border border-slate-800"
              >
                <Bell className="w-5 h-5" />
              </Button>
              <Button className="bg-emerald-500 text-black hover:bg-emerald-400">
                New Rule
              </Button>
            </div>
          </div>
        </header>

        <div className="px-4 md:px-6 py-6 space-y-6">
          <div className="grid md:grid-cols-4 gap-4">
            {summaryCards.map((card, idx) => {
              const value =
                idx === 0
                  ? stats.inFlight
                  : idx === 1
                  ? stats.activeRiders
                  : idx === 2
                  ? `${stats.avgLatency}m`
                  : stats.openIssues;
              const Icon = card.icon;
              return (
                <Card
                  key={card.label}
                  className="bg-[#0f1629] border-slate-800/80 shadow-lg shadow-emerald-500/5"
                >
                  <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                    <CardTitle className="text-sm text-slate-400">
                      {card.label}
                    </CardTitle>
                    <Icon className="w-5 h-5 text-emerald-300" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-semibold text-white">{value}</div>
                    <div className="text-xs text-emerald-300 mt-1">live</div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {page === "command" && (
            <>
              <section className="grid lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 space-y-4">
                  <Card className="bg-[#0f1629] border-slate-800/80">
                    <CardHeader className="flex flex-row items-center justify-between pb-3">
                      <CardTitle className="text-base text-slate-200">
                        Live Pipeline
                      </CardTitle>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        Updated 10s ago
                      </div>
                    </CardHeader>
                    <CardContent className="overflow-x-auto pb-4">
                      <div className="min-w-[960px] grid grid-cols-7 gap-3">
                        {pipeline.map((stage) => (
                          <div
                            key={stage}
                            className="bg-slate-900/60 border border-slate-800/70 rounded-lg p-3 space-y-3"
                          >
                            <div className="flex items-center justify-between text-xs text-slate-400">
                              <span>{stage}</span>
                              <span className="px-2 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700 text-[11px]">
                                {ordersByStage[stage].length}
                              </span>
                            </div>
                            <div className="space-y-3">
                              {ordersByStage[stage].map((order) => (
                                <div
                                  key={order.id}
                                  className="rounded-lg border border-slate-800 bg-slate-900/80 p-3 space-y-2 shadow-sm"
                                >
                                  <div className="flex items-center justify-between">
                                    <div className="font-semibold text-sm text-white">
                                      {order.id}
                                    </div>
                                    <StageChip stage={order.stage} />
                                  </div>
                                  <div className="text-xs text-slate-400">
                                    {order.restaurant} · {order.items} items · {order.zone}
                                  </div>
                                  <div className="flex items-center gap-3 text-[11px] text-slate-300">
                                    <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
                                      Prep {formatMinutes(order.prepMinutes)}
                                    </span>
                                    <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
                                      Wait {formatMinutes(order.waitMinutes)}
                                    </span>
                                    <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
                                      ETA {formatMinutes(order.customerEtaMin)}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between">
                                    <div className="text-xs text-slate-500">
                                      Rider:{" "}
                                      {order.assignedRiderId ? (
                                        <span className="text-slate-100">
                                          {order.assignedRiderId}
                                        </span>
                                      ) : (
                                        <span className="text-amber-300">Unassigned</span>
                                      )}
                                    </div>
                                    <div className="flex gap-2">
                                      {order.stage !== "Delivered" && (
                                        <Button
                                          variant="secondary"
                                          size="sm"
                                          className="bg-slate-800 text-slate-100 border border-slate-700"
                                          onClick={() => advanceOrder(order.id)}
                                        >
                                          Advance
                                        </Button>
                                      )}
                                      {order.stage === "Ready" && (
                                        <Button
                                          size="sm"
                                          className="bg-emerald-500 text-black hover:bg-emerald-400"
                                          onClick={() => assignRider(order.id)}
                                        >
                                          Assign rider
                                        </Button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </div>

                <div className="space-y-4">
                  <Card className="bg-[#0f1629] border-slate-800/80">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base text-slate-200">
                        Zone Map (mock)
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="aspect-video rounded-lg bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-800 relative overflow-hidden">
                        <div className="absolute inset-0 grid grid-cols-3 grid-rows-2">
                          {["Downtown", "Midtown", "Waterfront", "Harbor", "Uptown", "East"].map(
                            (zone, idx) => (
                              <div
                                key={zone}
                                className="border border-slate-800/60 text-[11px] text-slate-400 flex items-start p-2 gap-2"
                              >
                                <div
                                  className={cn(
                                    "w-2 h-2 rounded-full mt-1",
                                    idx % 2 === 0 ? "bg-emerald-400" : "bg-blue-400"
                                  )}
                                />
                                {zone}
                              </div>
                            )
                          )}
                        </div>
                        <div className="absolute bottom-2 left-2 flex gap-2 text-[10px]">
                          <span className="px-2 py-1 bg-emerald-500/20 text-emerald-100 rounded border border-emerald-400/40">
                            Delivering
                          </span>
                          <span className="px-2 py-1 bg-blue-500/20 text-blue-100 rounded border border-blue-400/40">
                            En Route
                          </span>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {riders.slice(0, 4).map((rider) => (
                          <div
                            key={rider.id}
                            className="rounded-lg border border-slate-800 bg-slate-900/80 p-3 text-xs flex items-center justify-between"
                          >
                            <div>
                              <div className="text-slate-100 font-semibold">
                                {rider.name}
                              </div>
                              <div className="text-slate-400">
                                {rider.vehicle} · {rider.zone}
                              </div>
                            </div>
                            <span className="px-2 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700">
                              {rider.state}
                            </span>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="bg-[#0f1629] border-slate-800/80">
                    <CardHeader className="pb-3 flex flex-row items-center justify-between">
                      <CardTitle className="text-base text-slate-200">
                        Issues (priority)
                      </CardTitle>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-emerald-300 hover:text-white"
                      >
                        View all
                      </Button>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {issues.map((issue) => (
                        <div
                          key={issue.id}
                          className="rounded-lg border border-slate-800 bg-slate-900/80 p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <SeverityChip severity={issue.severity} />
                              <span className="text-slate-200 text-sm">
                                {issue.title}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-400">
                              {issue.openedMinAgo}m
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs text-slate-400">
                            <span>{issue.owner}</span>
                            <div className="flex gap-2">
                              {issue.status !== "Resolved" && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  className="bg-slate-800 text-slate-100 border border-slate-700"
                                  onClick={() => resolveIssue(issue.id)}
                                >
                                  Resolve
                                </Button>
                              )}
                              <Button
                                size="sm"
                                className="bg-amber-500 text-black hover:bg-amber-400"
                              >
                                Reassign
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                </div>
              </section>
            </>
          )}

          {page === "dispatch" && (
            <section className="space-y-4">
              <Card className="bg-[#0f1629] border-slate-800/80">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base text-slate-200">
                    Ready & Unassigned
                  </CardTitle>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="text-left text-slate-400 border-b border-slate-800">
                        <th className="py-2">Order</th>
                        <th className="py-2">Restaurant</th>
                        <th className="py-2">Zone</th>
                        <th className="py-2">Prep</th>
                        <th className="py-2">Wait</th>
                        <th className="py-2">ETA</th>
                        <th className="py-2">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {orders
                        .filter((o) => ["Ready", "Assigned", "Pickup"].includes(o.stage))
                        .map((order) => (
                          <tr key={order.id} className="text-slate-200">
                            <td className="py-3 font-semibold">{order.id}</td>
                            <td className="py-3">{order.restaurant}</td>
                            <td className="py-3">{order.zone}</td>
                            <td className="py-3">{formatMinutes(order.prepMinutes)}</td>
                            <td className="py-3">{formatMinutes(order.waitMinutes)}</td>
                            <td className="py-3">{formatMinutes(order.customerEtaMin)}</td>
                            <td className="py-3">
                              <div className="flex gap-2">
                                {!order.assignedRiderId && (
                                  <Button
                                    size="sm"
                                    className="bg-emerald-500 text-black hover:bg-emerald-400"
                                    onClick={() => assignRider(order.id)}
                                  >
                                    Auto-assign
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  className="bg-slate-800 text-slate-100 border border-slate-700"
                                  onClick={() => advanceOrder(order.id)}
                                >
                                  Advance
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>

              <Card className="bg-[#0f1629] border-slate-800/80">
                <CardHeader className="pb-3 flex flex-row items-center justify-between">
                  <CardTitle className="text-base text-slate-200">
                    Rider capacity
                  </CardTitle>
                  <div className="text-xs text-slate-500">Last ping 5s</div>
                </CardHeader>
                <CardContent className="grid md:grid-cols-3 gap-3">
                  {riders.map((rider) => (
                    <div
                      key={rider.id}
                      className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-white font-semibold">{rider.name}</div>
                          <div className="text-xs text-slate-400">
                            {rider.vehicle} · {rider.zone}
                          </div>
                        </div>
                        <span className="px-2 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700 text-[11px]">
                          {rider.state}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400">
                        On-hand orders: {rider.onHandOrders} · Last ping {rider.lastPingMin}m
                      </div>
                      <Spark
                        values={[rider.onHandOrders + 1, 2, 3, 1, rider.onHandOrders + 2, 2]}
                        color="#38bdf8"
                      />
                    </div>
                  ))}
                </CardContent>
              </Card>
            </section>
          )}

          {page === "issues" && (
            <section className="space-y-4">
              <Card className="bg-[#0f1629] border-slate-800/80">
                <CardHeader className="pb-3 flex flex-row items-center justify-between">
                  <CardTitle className="text-base text-slate-200">
                    Incident queue
                  </CardTitle>
                  <Button size="sm" className="bg-amber-500 text-black hover:bg-amber-400">
                    Escalate playbook
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3">
                  {issues.map((issue) => (
                    <div
                      key={issue.id}
                      className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <SeverityChip severity={issue.severity} />
                          <div className="text-white font-semibold">{issue.title}</div>
                        </div>
                        <div className="text-xs text-slate-400">
                          {issue.openedMinAgo}m · {issue.source}
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>Owner: {issue.owner}</span>
                        <div className="flex gap-2">
                          {issue.status !== "Resolved" && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="bg-slate-800 text-slate-100 border border-slate-700"
                              onClick={() => resolveIssue(issue.id)}
                            >
                              Resolve
                            </Button>
                          )}
                          <Button
                            size="sm"
                            className="bg-blue-500 text-black hover:bg-blue-400"
                          >
                            Re-route
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </section>
          )}

          {page === "metrics" && (
            <section className="space-y-4">
              <div className="grid md:grid-cols-3 gap-4">
                {[
                  { label: "Orders / hr", value: "184", delta: "+8%" },
                  { label: "Median prep time", value: "16m", delta: "-5%" },
                  { label: "Assignment latency", value: "6m", delta: "-9%" },
                  { label: "Pickup→Dropoff", value: "22m", delta: "+2%" },
                  { label: "Success rate", value: "97.1%", delta: "+0.4%" },
                  { label: "Cancellation", value: "1.8%", delta: "-0.3%" },
                ].map((metric) => (
                  <Card
                    key={metric.label}
                    className="bg-[#0f1629] border-slate-800/80 shadow-sm"
                  >
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm text-slate-300">
                        {metric.label}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-center justify-between">
                        <div className="text-2xl font-semibold text-white">
                          {metric.value}
                        </div>
                        <span className="text-xs px-2 py-1 rounded bg-emerald-500/20 text-emerald-100 border border-emerald-400/30">
                          {metric.delta}
                        </span>
                      </div>
                      <div className="mt-2">
                        <Spark values={[2, 5, 3, 6, 9, 7, 10]} />
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <Card className="bg-[#0f1629] border-slate-800/80">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base text-slate-200">
                    Bottlenecks by zone (mock)
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid md:grid-cols-3 gap-3">
                  {[
                    { zone: "Downtown", issue: "Prep backlog", level: "High" },
                    { zone: "Midtown", issue: "Rider idle", level: "Medium" },
                    { zone: "Waterfront", issue: "Traffic delay", level: "Medium" },
                  ].map((row) => (
                    <div
                      key={row.zone}
                      className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="text-white font-semibold">{row.zone}</div>
                        <span className="px-2 py-1 text-[11px] rounded bg-amber-500/20 text-amber-100 border border-amber-400/30">
                          {row.level}
                        </span>
                      </div>
                      <div className="text-sm text-slate-300">{row.issue}</div>
                      <Spark values={[1, 4, 3, 6, 4, 5, 7]} color="#f59e0b" />
                    </div>
                  ))}
                </CardContent>
              </Card>
            </section>
          )}
        </div>
      </main>
    </div>
  );
};

export default App;
