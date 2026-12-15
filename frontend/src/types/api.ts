export type QueryParamValue = string | number | boolean | null | undefined;
export type QueryParams = Record<string, QueryParamValue | QueryParamValue[]>;

export type ApiErrorKind = 'http' | 'network' | 'response' | 'aborted';
export type ValidationErrors = Record<string, unknown>;
export type ApiErrorDetails = ValidationErrors | string | null;

export class ApiRequestError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly details: ApiErrorDetails;
  readonly fieldErrors?: ValidationErrors;

  constructor(
    message: string,
    options: {
      kind: ApiErrorKind;
      status?: number;
      details?: ApiErrorDetails;
      fieldErrors?: ValidationErrors;
    },
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.kind = options.kind;
    this.status = options.status;
    this.details = options.details ?? null;
    this.fieldErrors = options.fieldErrors;
  }
}

export type ApiRequestOptions<TBody = unknown> = Omit<RequestInit, 'body'> & {
  body?: TBody;
  query?: QueryParams;
};
