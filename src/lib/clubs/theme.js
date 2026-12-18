export const CLUB_THEMES = {
  emerald: {
    key: "emerald",
    label: "Esmeralda",
    swatch: "bg-emerald-500",
    accentText: "text-emerald-400",
    accentIcon: "text-emerald-500",
    accentSoftBg: "bg-emerald-500/10",
    accentSoftRing: "ring-emerald-500/30",
    navActive: "bg-emerald-500/10 text-emerald-400 ring-1 ring-inset ring-emerald-500/25",
    badgeClass: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
  },
  amber: {
    key: "amber",
    label: "Dourado VIP",
    swatch: "bg-amber-400",
    accentText: "text-amber-400",
    accentIcon: "text-amber-400",
    accentSoftBg: "bg-amber-400/10",
    accentSoftRing: "ring-amber-400/30",
    navActive: "bg-amber-400/10 text-amber-400 ring-1 ring-inset ring-amber-400/25",
    badgeClass: "border-amber-400/30 bg-amber-400/10 text-amber-400",
  },
  sky: {
    key: "sky",
    label: "Azul Royal",
    swatch: "bg-sky-400",
    accentText: "text-sky-400",
    accentIcon: "text-sky-400",
    accentSoftBg: "bg-sky-400/10",
    accentSoftRing: "ring-sky-400/30",
    navActive: "bg-sky-400/10 text-sky-400 ring-1 ring-inset ring-sky-400/25",
    badgeClass: "border-sky-400/30 bg-sky-400/10 text-sky-400",
  },
  rose: {
    key: "rose",
    label: "Rubi",
    swatch: "bg-rose-400",
    accentText: "text-rose-400",
    accentIcon: "text-rose-400",
    accentSoftBg: "bg-rose-400/10",
    accentSoftRing: "ring-rose-400/30",
    navActive: "bg-rose-400/10 text-rose-400 ring-1 ring-inset ring-rose-400/25",
    badgeClass: "border-rose-400/30 bg-rose-400/10 text-rose-400",
  },
  violet: {
    key: "violet",
    label: "Violeta",
    swatch: "bg-violet-400",
    accentText: "text-violet-400",
    accentIcon: "text-violet-400",
    accentSoftBg: "bg-violet-400/10",
    accentSoftRing: "ring-violet-400/30",
    navActive: "bg-violet-400/10 text-violet-400 ring-1 ring-inset ring-violet-400/25",
    badgeClass: "border-violet-400/30 bg-violet-400/10 text-violet-400",
  },
};

export const CLUB_THEME_OPTIONS = Object.values(CLUB_THEMES).map((t) => ({
  value: t.key,
  label: t.label,
}));

export const CLUB_FEATURES_META = [
  // Abas do menu lateral (páginas)
  {
    key: "dashboard",
    group: "menu",
    href: "/dashboard",
    label: "Aba Dashboard",
    description: "Visão executiva com indicadores, movimento do dia e lastro.",
    ready: true,
  },
  {
    key: "jogadores",
    group: "menu",
    href: "/jogadores",
    label: "Aba Jogadores",
    description: "CRM de jogadores, acompanhamento de saldo e extrato WhatsApp.",
    ready: true,
  },
  {
    key: "movimentacoes",
    group: "menu",
    href: "/movimentacoes",
    label: "Aba Caixa e Fichas",
    description: "Envio de fichas, cards não pagos, saques Pix e livro-razão.",
    ready: true,
  },
  {
    key: "mesas",
    group: "menu",
    href: "/mesas",
    label: "Aba Mesas e Rake",
    description: "Abertura/fechamento de mesas, modelos salvos e saque de rake.",
    ready: true,
  },
  {
    key: "financeiro",
    group: "menu",
    href: "/financeiro",
    label: "Aba Financeiro",
    description: "Despesas operacionais, retiradas de sócios e divisão societária.",
    ready: true,
  },
  {
    key: "configuracoes",
    group: "menu",
    href: "/configuracoes",
    label: "Aba Configurações",
    description: "Parâmetros do clube, divisão de sócios e equipe de gestores.",
    ready: true,
  },
  // Funcionalidades internas
  {
    key: "fiado",
    group: "feature",
    label: "Controle de Fiado",
    description: "Envio fiado/parcial, cards não pagos, abatimento no saque e cobrança WhatsApp.",
    ready: true,
  },
  {
    key: "conciliacao",
    group: "feature",
    label: "Conciliação Bancária",
    description: "Comparar Caixa Total (Pix) calculado com o saldo real informado do banco.",
    ready: true,
  },
  {
    key: "aging",
    group: "feature",
    label: "Aging de Fiado",
    description: "Destaque de dívidas em aberto há mais de 7 e 15 dias.",
    ready: true,
  },
  {
    key: "exportacao",
    group: "feature",
    label: "Exportação (CSV / PDF)",
    description: "Botões para exportar relatórios em CSV e imprimir fechamento em PDF.",
    ready: true,
  },
  {
    key: "auditoria",
    group: "feature",
    label: "Trilha de Auditoria",
    description: "Histórico de edições/exclusões em transações, jogadores, despesas e clube.",
    ready: true,
  },
  // Módulos futuros
  {
    key: "bar",
    group: "future",
    label: "Comanda de Bar",
    description: "Consumo e comandas para casas físicas.",
    ready: false,
  },
  {
    key: "dealers",
    group: "future",
    label: "Caixinha de Dealers",
    description: "Controle de caixinha e repasses de dealers.",
    ready: false,
  },
  {
    key: "torneios",
    group: "future",
    label: "Torneios",
    description: "Grade de torneios, rebuys e premiação.",
    ready: false,
  },
];

export const DEFAULT_CLUB_FEATURES = {
  dashboard: true,
  jogadores: true,
  movimentacoes: true,
  mesas: true,
  financeiro: true,
  configuracoes: true,
  fiado: true,
  conciliacao: true,
  aging: true,
  exportacao: true,
  auditoria: true,
  bar: false,
  dealers: false,
  torneios: false,
};

export function normalizeClubFeatures(raw) {
  const obj = raw && typeof raw === "object" ? raw : {};
  return {
    dashboard: obj.dashboard !== false,
    jogadores: obj.jogadores !== false,
    movimentacoes: obj.movimentacoes !== false,
    mesas: obj.mesas !== false,
    financeiro: obj.financeiro !== false,
    configuracoes: obj.configuracoes !== false,
    fiado: obj.fiado !== false,
    conciliacao: obj.conciliacao !== false,
    aging: obj.aging !== false,
    exportacao: obj.exportacao !== false,
    auditoria: obj.auditoria !== false,
    bar: Boolean(obj.bar),
    dealers: Boolean(obj.dealers),
    torneios: Boolean(obj.torneios),
  };
}

export function getDefaultClubRoute(features) {
  const normalized = normalizeClubFeatures(features);
  const firstMenu = CLUB_FEATURES_META.find(
    (item) => item.group === "menu" && normalized[item.key] !== false
  );
  return firstMenu?.href ?? "/acesso-negado";
}

export function getClubTheme(themeColor) {
  return CLUB_THEMES[themeColor] ?? CLUB_THEMES.emerald;
}
