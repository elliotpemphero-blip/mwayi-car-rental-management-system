export type ApiError = {
  message: string;
  status?: number;
  details?: unknown;
};

export type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: unknown;
};
