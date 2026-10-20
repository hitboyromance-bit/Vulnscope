export type SavedSearch = {
  id: string;
  name: string;
  query: string;
  cweId: string;
  severity: string;
  days: string;
  seenIds: string[];
  lastCheckedAt: string;
};

export type SearchAlert = {
  id: string;
  searchId: string;
  searchName: string;
  cveId: string;
  createdAt: string;
};
