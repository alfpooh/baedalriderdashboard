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
  | "접수"
  | "조리중"
  | "준비완료"
  | "배차"
  | "픽업"
  | "배달중"
  | "완료";

type RiderState = "대기중" | "이동중" | "배달중" | "휴식";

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
  vehicle: "자전거" | "오토바이" | "자동차";
  lastPingMin: number;
  onHandOrders: number;
};

type IssueSeverity = "낮음" | "보통" | "높음" | "긴급";

type Issue = {
  id: string;
  title: string;
  source: string;
  severity: IssueSeverity;
  owner: string;
  openedMinAgo: number;
  status: "진행중" | "모니터링" | "해결됨";
};

const pipeline: OrderStage[] = [
  "접수",
  "조리중",
  "준비완료",
  "배차",
  "픽업",
  "배달중",
  "완료",
];

const initialOrders: Order[] = [
  {
    id: "ORD-4821",
    restaurant: "마포갈매기",
    items: 5,
    zone: "강남",
    stage: "준비완료",
    prepMinutes: 18,
    waitMinutes: 4,
    customerEtaMin: 22,
    openedAt: "2026-02-05T11:30:00+09:00",
  },
  {
    id: "ORD-4822",
    restaurant: "설빙 역삼점",
    items: 3,
    zone: "여의도",
    stage: "배차",
    assignedRiderId: "RD-14",
    prepMinutes: 14,
    waitMinutes: 7,
    customerEtaMin: 18,
    openedAt: "2026-02-05T11:35:00+09:00",
  },
  {
    id: "ORD-4823",
    restaurant: "피자알볼로 신촌점",
    items: 2,
    zone: "홍대",
    stage: "조리중",
    prepMinutes: 9,
    waitMinutes: 0,
    customerEtaMin: 32,
    openedAt: "2026-02-05T11:36:00+09:00",
  },
  {
    id: "ORD-4824",
    restaurant: "하노이의아침",
    items: 4,
    zone: "홍대",
    stage: "배달중",
    assignedRiderId: "RD-08",
    prepMinutes: 16,
    waitMinutes: 2,
    customerEtaMin: 9,
    openedAt: "2026-02-05T11:18:00+09:00",
  },
  {
    id: "ORD-4825",
    restaurant: "커리왕",
    items: 6,
    zone: "잠실",
    stage: "픽업",
    assignedRiderId: "RD-22",
    prepMinutes: 20,
    waitMinutes: 5,
    customerEtaMin: 28,
    openedAt: "2026-02-05T11:28:00+09:00",
  },
  {
    id: "ORD-4826",
    restaurant: "신선설농탕",
    items: 3,
    zone: "강남",
    stage: "접수",
    prepMinutes: 0,
    waitMinutes: 0,
    customerEtaMin: 35,
    openedAt: "2026-02-05T11:40:00+09:00",
  },
];

const initialRiders: Rider[] = [
  {
    id: "RD-08",
    name: "김민수",
    state: "배달중",
    zone: "홍대",
    vehicle: "자전거",
    lastPingMin: 3,
    onHandOrders: 1,
  },
  {
    id: "RD-14",
    name: "이준혁",
    state: "이동중",
    zone: "여의도",
    vehicle: "오토바이",
    lastPingMin: 2,
    onHandOrders: 0,
  },
  {
    id: "RD-22",
    name: "박지현",
    state: "배달중",
    zone: "잠실",
    vehicle: "자전거",
    lastPingMin: 1,
    onHandOrders: 1,
  },
  {
    id: "RD-31",
    name: "최영희",
    state: "대기중",
    zone: "강남",
    vehicle: "자동차",
    lastPingMin: 5,
    onHandOrders: 0,
  },
  {
    id: "RD-33",
    name: "정현우",
    state: "대기중",
    zone: "홍대",
    vehicle: "자전거",
    lastPingMin: 4,
    onHandOrders: 0,
  },
];

const initialIssues: Issue[] = [
  {
    id: "INC-104",
    title: "조리 SLA 초과 (22분) — 마포갈매기",
    source: "주방",
    severity: "높음",
    owner: "운영팀 · 김대리",
    openedMinAgo: 12,
    status: "진행중",
  },
  {
    id: "INC-105",
    title: "라이더 대기 14분 (홍대)",
    source: "라이더 RD-33",
    severity: "보통",
    owner: "배차팀 · 이과장",
    openedMinAgo: 9,
    status: "모니터링",
  },
  {
    id: "INC-106",
    title: "고객 주소 변경 — ORD-4824",
    source: "고객",
    severity: "낮음",
    owner: "고객센터 · 박사원",
    openedMinAgo: 6,
    status: "진행중",
  },
];

const stageColors: Record<OrderStage, string> = {
  "접수": "bg-slate-800/60 text-slate-100",
  "조리중": "bg-amber-500/15 text-amber-200 border border-amber-500/40",
  "준비완료": "bg-emerald-500/15 text-emerald-200 border border-emerald-500/40",
  "배차": "bg-blue-500/15 text-blue-200 border border-blue-500/40",
  "픽업": "bg-cyan-500/15 text-cyan-100 border border-cyan-500/40",
  "배달중": "bg-indigo-500/15 text-indigo-100 border border-indigo-500/40",
  "완료": "bg-slate-700 text-slate-300",
};

const severityColors: Record<IssueSeverity, string> = {
  "낮음": "bg-slate-700 text-slate-100",
  "보통": "bg-amber-500/20 text-amber-100 border border-amber-400/30",
  "높음": "bg-orange-500/20 text-orange-100 border border-orange-400/30",
  "긴급": "bg-red-600/20 text-red-100 border border-red-500/40",
};

const nextStage = (stage: OrderStage): OrderStage => {
  const idx = pipeline.indexOf(stage);
  return pipeline[Math.min(idx + 1, pipeline.length - 1)];
};

const formatMinutes = (min: number) => `${min}분`;

const summaryCards = [
  { label: "진행중 주문", icon: Flame },
  { label: "활동중 라이더", icon: Truck },
  { label: "배차 대기시간", icon: Clock4 },
  { label: "미해결 이슈", icon: AlertTriangle },
];

const PageTabs: React.FC<{
  active: string;
  onChange: (value: string) => void;
}> = ({ active, onChange }) => {
  const tabs = [
    { id: "command", label: "관제 센터" },
    { id: "dispatch", label: "배차 현황" },
    { id: "issues", label: "이슈 관리" },
    { id: "metrics", label: "통계 지표" },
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
    const inFlight = orders.filter((o) => o.stage !== "완료").length;
    const activeRiders = riders.filter((r) => r.state !== "휴식").length;
    const assignmentLatencies = orders
      .filter((o) => ["준비완료", "배차", "픽업"].includes(o.stage))
      .map((o) => o.waitMinutes);
    const avgLatency =
      assignmentLatencies.reduce((a, b) => a + b, 0) /
      Math.max(assignmentLatencies.length, 1);
    return {
      inFlight,
      activeRiders,
      avgLatency: Math.round(avgLatency),
      openIssues: issues.filter((i) => i.status !== "해결됨").length,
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
                riders.find((r) => r.zone === o.zone && r.state === "대기중")?.id ||
                riders.find((r) => r.state === "대기중")?.id,
              stage: "배차",
              waitMinutes: o.waitMinutes + 2,
            }
          : o
      )
    );
    setRiders((prev) =>
      prev.map((r) =>
        r.state === "대기중"
          ? { ...r, state: "이동중", onHandOrders: r.onHandOrders + 1 }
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
              stage: o.stage === "완료" ? o.stage : nextStage(o.stage),
            }
          : o
      )
    );
  };

  const resolveIssue = (issueId: string) => {
    setIssues((prev) =>
      prev.map((i) => (i.id === issueId ? { ...i, status: "해결됨" } : i))
    );
  };

  const ordersByStage = useMemo(() => {
    const grouped: Record<OrderStage, Order[]> = {
      "접수": [],
      "조리중": [],
      "준비완료": [],
      "배차": [],
      "픽업": [],
      "배달중": [],
      "완료": [],
    };
    orders.forEach((o) => grouped[o.stage].push(o));
    return grouped;
  }, [orders]);

  return (
    <div className="min-h-screen bg-[#0b1220] text-slate-100 flex">
      <aside className="hidden md:flex flex-col w-60 border-r border-slate-800/70 bg-[#0f1629]">
        <div className="px-5 h-16 flex items-center gap-2 border-b border-slate-800/70">
          <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-200 font-semibold">
            배
          </div>
          <div>
            <p className="text-sm text-slate-300">배달 관제</p>
            <p className="text-xs text-slate-500">서울 지역</p>
          </div>
        </div>
        <nav className="flex-1 px-4 py-4 space-y-1 text-sm">
          {[
            { id: "command", label: "관제 센터", count: stats.inFlight },
            { id: "dispatch", label: "배차 현황", count: stats.activeRiders },
            { id: "issues", label: "이슈 관리", count: stats.openIssues },
            { id: "metrics", label: "통계 지표", count: 8 },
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
            <span>자동 배차</span>
            <span className="text-emerald-300">켜짐</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            SLA 모니터링 활성화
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
              <span className="font-semibold">배달 관제</span>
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
                새 규칙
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
                    <div className="text-xs text-emerald-300 mt-1">실시간</div>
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
                        실시간 주문 현황
                      </CardTitle>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        10초 전 업데이트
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
                                    {order.restaurant} · {order.items}개 · {order.zone}
                                  </div>
                                  <div className="flex items-center gap-3 text-[11px] text-slate-300">
                                    <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
                                      조리 {formatMinutes(order.prepMinutes)}
                                    </span>
                                    <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
                                      대기 {formatMinutes(order.waitMinutes)}
                                    </span>
                                    <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
                                      도착예정 {formatMinutes(order.customerEtaMin)}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between">
                                    <div className="text-xs text-slate-500">
                                      라이더:{" "}
                                      {order.assignedRiderId ? (
                                        <span className="text-slate-100">
                                          {order.assignedRiderId}
                                        </span>
                                      ) : (
                                        <span className="text-amber-300">미배차</span>
                                      )}
                                    </div>
                                    <div className="flex gap-2">
                                      {order.stage !== "완료" && (
                                        <Button
                                          variant="secondary"
                                          size="sm"
                                          className="bg-slate-800 text-slate-100 border border-slate-700"
                                          onClick={() => advanceOrder(order.id)}
                                        >
                                          진행
                                        </Button>
                                      )}
                                      {order.stage === "준비완료" && (
                                        <Button
                                          size="sm"
                                          className="bg-emerald-500 text-black hover:bg-emerald-400"
                                          onClick={() => assignRider(order.id)}
                                        >
                                          배차하기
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
                        서울 지역 지도
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="aspect-video rounded-lg bg-gradient-to-br from-slate-900 to-slate-800 border border-slate-800 relative overflow-hidden">
                        <div className="absolute inset-0 grid grid-cols-3 grid-rows-2">
                          {["강남", "홍대", "여의도", "잠실", "신촌", "이태원"].map(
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
                            배달중
                          </span>
                          <span className="px-2 py-1 bg-blue-500/20 text-blue-100 rounded border border-blue-400/40">
                            이동중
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
                        이슈 (우선순위)
                      </CardTitle>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-emerald-300 hover:text-white"
                      >
                        전체보기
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
                              {issue.openedMinAgo}분 전
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs text-slate-400">
                            <span>{issue.owner}</span>
                            <div className="flex gap-2">
                              {issue.status !== "해결됨" && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  className="bg-slate-800 text-slate-100 border border-slate-700"
                                  onClick={() => resolveIssue(issue.id)}
                                >
                                  해결
                                </Button>
                              )}
                              <Button
                                size="sm"
                                className="bg-amber-500 text-black hover:bg-amber-400"
                              >
                                재배정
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
                    대기중 및 미배차
                  </CardTitle>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead>
                      <tr className="text-left text-slate-400 border-b border-slate-800">
                        <th className="py-2">주문</th>
                        <th className="py-2">가게</th>
                        <th className="py-2">지역</th>
                        <th className="py-2">조리</th>
                        <th className="py-2">대기</th>
                        <th className="py-2">도착예정</th>
                        <th className="py-2">관리</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {orders
                        .filter((o) => ["준비완료", "배차", "픽업"].includes(o.stage))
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
                                    자동배차
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  className="bg-slate-800 text-slate-100 border border-slate-700"
                                  onClick={() => advanceOrder(order.id)}
                                >
                                  진행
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
                    라이더 현황
                  </CardTitle>
                  <div className="text-xs text-slate-500">5초 전 업데이트</div>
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
                        보유 주문: {rider.onHandOrders}건 · {rider.lastPingMin}분 전 응답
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
                    이슈 대기열
                  </CardTitle>
                  <Button size="sm" className="bg-amber-500 text-black hover:bg-amber-400">
                    에스컬레이션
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
                          {issue.openedMinAgo}분 전 · {issue.source}
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span>담당자: {issue.owner}</span>
                        <div className="flex gap-2">
                          {issue.status !== "해결됨" && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="bg-slate-800 text-slate-100 border border-slate-700"
                              onClick={() => resolveIssue(issue.id)}
                            >
                              해결
                            </Button>
                          )}
                          <Button
                            size="sm"
                            className="bg-blue-500 text-black hover:bg-blue-400"
                          >
                            경로변경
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
                  { label: "시간당 주문", value: "184건", delta: "+8%" },
                  { label: "평균 조리시간", value: "16분", delta: "-5%" },
                  { label: "배차 대기시간", value: "6분", delta: "-9%" },
                  { label: "픽업→배달완료", value: "22분", delta: "+2%" },
                  { label: "배달 성공률", value: "97.1%", delta: "+0.4%" },
                  { label: "취소율", value: "1.8%", delta: "-0.3%" },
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
                    지역별 병목 현황
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid md:grid-cols-3 gap-3">
                  {[
                    { zone: "강남", issue: "조리 지연", level: "높음" },
                    { zone: "홍대", issue: "라이더 대기", level: "보통" },
                    { zone: "여의도", issue: "교통 지연", level: "보통" },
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
