export type ReturnItem = {
  id: string;
  rowIndex: number;
  reportDate: string | null;
  reportDateParsed: string | null;
  orderCode: string | null;
  channel: string | null;
  productName: string | null;
  orderedVariant: string | null;
  orderedQty: number | null;
  packedVariant: string | null;
  packedQty: number | null;
  itemCondition: string | null;
  severity: string | null;
  note: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  updatedAt: string;
};

export type ReturnChange = {
  id: string;
  type: 'added' | 'updated' | 'removed' | 'initial';
  orderCode: string | null;
  productName: string | null;
  summary: string;
  createdAt: string;
};

export type LabelCount = {
  label: string;
  count: number;
};

export type ReturnsDashboard = {
  items: ReturnItem[];
  summary: {
    total: number;
    today: number;
    last7Days: number;
    unreviewed: number;
    bySeverity: LabelCount[];
    byChannel: LabelCount[];
    byCondition: LabelCount[];
  };
  changes: ReturnChange[];
  sync: {
    lastRunAt: string | null;
    lastSuccessAt: string | null;
    lastChangeAt: string | null;
    lastError: string | null;
  };
  config: {
    sheetConfigured: boolean;
    sheetUrl: string | null;
    pollSeconds: number;
    colorConfigured: boolean;
  };
};

export type ConfirmReviewResult = {
  confirmed: number;
  sheetColored: boolean;
  sheetError: string | null;
};

export type ReturnChangeNotification = {
  added: number;
  updated: number;
  removed: number;
  summary: string;
};
