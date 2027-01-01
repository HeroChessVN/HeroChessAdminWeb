import { apiProblem, loadTitle } from './apiProblem';
import { heroPriceHint } from './format';
// Vai trò file: HTTP client cho Admin API. Base URL tương đối ('/api/v1') để đi qua Vite proxy /
// cùng-origin static hosting — backend không bật CORS nên không được gọi cross-origin.
// Xử lý 401 (refresh token rồi thử lại, hoặc đăng xuất) và 403 (không đủ quyền).

const BASE_URL = (import.meta.env.VITE_ADMIN_API_URL as string | undefined)?.replace(/\/$/, '') ?? '/api/v1';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly details: unknown;

  constructor(status: number, code: string | null, readonly explanation: string, details?: unknown,
    readonly requestId?: string, readonly title?: string) {
    super(requestId ? explanation + ' Mã tra cứu: ' + requestId : explanation);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  // isPermission: 403 = đã đăng nhập nhưng thiếu quyền miền (không phải lỗi hệ thống).
  get isPermission() {
    return this.status === 403;
  }

  // isUnauthorized: 401 = token hết hạn hoặc không hợp lệ.
  get isUnauthorized() {
    return this.status === 401;
  }
}

// TokenProvider: hook gắn vào AuthContext để client luôn lấy token mới nhất và gọi khi logout.
let accessToken = '';
let onUnauthorized: (() => void) | null = null;
let refreshHandler: (() => Promise<string | null>) | null = null;

export function configureAuth(options: {
  getAccessToken: () => string;
  onUnauthorized: () => void;
  refresh: () => Promise<string | null>;
}): void {
  accessToken = options.getAccessToken();
  onUnauthorized = options.onUnauthorized;
  refreshHandler = options.refresh;
}

export function setAccessToken(token: string): void {
  accessToken = token;
}

// buildQuery: Ghép query param, bỏ qua giá trị null/undefined/rỗng.
export function buildQuery(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === '') continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

const errorLabels: Record<string, string> = {
  SUPER_ADMIN_PROTECTED: 'Tài khoản Super Admin được bảo vệ.',
  REAUTH_REQUIRED: 'Vui lòng kiểm tra mật khẩu hiện tại.',
  POLICY_CHANGED: 'Giới hạn đã thay đổi. Kiểm tra lại trước khi lưu.',
  POLICY_READ_ONLY: 'Chỉ được đổi giới hạn tại tab Giới hạn thông số.',
  INVALID_POLICY: 'Kiểm tra lại giới hạn thông số.',
  HERO_ALREADY_OWNED: 'Người chơi đã sở hữu tướng này.',
  HERO_NOT_ADMIN_GRANTED: 'Chỉ có thể thu hồi tướng do quản trị viên cấp.',
  HERO_NOT_OWNED: 'Người chơi chưa sở hữu tướng này.',
  INVALID_STARTER_ARMY: 'Người mới sẽ không lập được đội. Kiểm tra Hero khởi đầu, ngân sách SP, giới hạn quân và ba kỹ năng chung.',
  HERO_NOT_FOUND: 'Không tìm thấy tướng.',
  HERO_CODE_EXISTS: 'Mã tướng đã tồn tại.',
  HERO_MODEL_REQUIRED: 'Cần chọn mô hình trước khi kích hoạt tướng.',
  TRAIT_IN_USE: 'Nội tại này đã được gán cho một tướng. Hãy kiểm tra tướng đang dùng nội tại này.',
  CONTENT_IN_USE: 'Nội dung này đang được sử dụng.',
  CHARACTER_EXISTS: 'Nhân vật này đã tồn tại.',
  CHARACTER_REQUIRED: 'Hãy chọn nhân vật.',
  INVALID_SETUP_POINTS: 'Điểm đội hình không hợp lệ.',
  INVALID_SKILL_TIMING: 'Kiểm tra lại thời gian hồi chiêu và số lượt kỹ năng có hiệu lực.',
  HERO_PRICE_TOO_HIGH: heroPriceHint,
  INVALID_COIN_PRICE: 'Nhập giá bán bằng số xu nguyên, từ 0 trở lên.',
  COIN_BALANCE_OVERFLOW: 'Số dư vượt quá giới hạn của ví.',
  DEFAULT_BOARD_FREE: 'Bàn cờ mặc định phải miễn phí.',
  DEFAULT_PIECE_FREE: 'Bộ quân mặc định phải miễn phí.',
  GIFT_CODE_EXISTS: 'Mã quà tặng đã tồn tại.',
  MAX_REDEMPTIONS_BELOW_USED: 'Giới hạn lượt đổi không được thấp hơn số lượt đã dùng.',
  INVALID_RECIPIENTS: 'Danh sách người nhận không hợp lệ.',
  INVALID_DATE_RANGE: 'Khoảng thời gian không hợp lệ.',
  INVALID_EXPIRY: 'Thời điểm hết hạn không hợp lệ.',
  CANNOT_MODIFY_SELF: 'Bạn không thể tự thay đổi tài khoản của mình trong thao tác này.',
  INVALID_CREDENTIALS: 'Email hoặc mật khẩu không đúng. Vui lòng thử lại.',
  ACCOUNT_LOCKED: 'Tài khoản tạm thời bị khóa. Vui lòng thử lại sau.',
  LOGIN_NOT_ALLOWED: 'Chưa thể đăng nhập. Vui lòng kiểm tra xem bạn đã xác minh email chưa.',
  TWO_FACTOR_REQUIRED: 'Tài khoản này yêu cầu xác thực hai bước.',
  ACCOUNT_CREATE_FAILED: 'Không thể tạo tài khoản. Hãy kiểm tra địa chỉ email và mật khẩu.',
  ACCOUNT_UPDATE_FAILED: 'Không thể cập nhật tài khoản.',
  INVALID_PERMISSIONS: 'Quyền truy cập không hợp lệ.',
  RELEASE_VERSION_EXISTS: 'Tên phiên bản đã tồn tại. Nhập tên khác rồi tạo lại.',
  RELEASE_IMMUTABLE: 'Phiên bản này đã phát hành. Tạo nháp mới để tiếp tục chỉnh sửa.',
  RELEASE_NOT_READY: 'Kiểm tra thông báo cập nhật, thông số luật và danh mục trước khi phát hành.',
  SKILL_TIMING_CHANGED: 'Thông số kỹ năng đã thay đổi. Ghi lại nội dung đang sửa rồi tải dữ liệu mới.',
  CONTENT_CONFLICT: 'Dữ liệu vừa được thay đổi. Ghi lại nội dung đang sửa và mở lại bản mới trước khi lưu.',
  TRAIT_CODE_EXISTS: 'Mã nội tại đã tồn tại. Chọn mã khác.',
  SP_BASELINE_REQUIRED: 'Lưu lại các điểm đã chỉnh riêng trước khi nhập danh mục vào nháp cũ.',
  SP_CATALOG_CHANGED: 'Điểm đội hình trong danh mục đã thay đổi. Đối chiếu lại trước khi nhập.',
  CUTOVER_MATCHES_REMAIN: 'Chờ các trận dùng luật cũ kết thúc rồi phát hành lại.',
  STALE_REVISION: 'Dữ liệu đã thay đổi. Hãy tải lại trước khi chỉnh sửa.',
  INTERNAL_ERROR: 'Máy chủ gặp lỗi khi xử lý yêu cầu. Vui lòng thử lại sau.'
};

export function errorLabel(code?: string | null, message?: string | null, status?: number): string {
  if (code && Object.hasOwn(errorLabels, code)) return errorLabels[code]!;
  if (message && /[àáâãèéêìíòóôõùúýăđĩũơưạ-ỹ]/iu.test(message)) return message;
  switch (status) {
    case 400: case 422: return 'Dữ liệu không hợp lệ. Hãy kiểm tra lại thông tin đã nhập.';
    case 401: return 'Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.';
    case 403: return 'Bạn không có quyền thực hiện thao tác này.';
    case 404: return 'Không tìm thấy dữ liệu yêu cầu.';
    case 409: return 'Dữ liệu đã tồn tại hoặc vừa thay đổi. Kiểm tra thông tin trùng và đối chiếu bản mới trước khi lưu lại.';
    case 429: return 'Có quá nhiều yêu cầu. Vui lòng thử lại sau.';
    default: return 'Không thể xử lý yêu cầu. Vui lòng thử lại sau.';
  }
}

async function sendRequest(url: string, options: RequestInit) {
  try {
    return await fetch(url, options);
  } catch (error) {
    if (error instanceof TypeError) throw new Error('Không kết nối được với máy chủ. Hãy kiểm tra kết nối mạng.');
    if (error instanceof Error && error.name === 'TimeoutError') throw new Error('Máy chủ phản hồi quá chậm. Vui lòng thử lại.');
    throw error;
  }
}

async function parseError(response: Response, title?: string): Promise<ApiError> {
  const payload: unknown = await response.json().catch(() => null);
  const { code, message, details, requestId } = apiProblem(payload, response.headers);
  const label = response.status >= 500 ? errorLabels.INTERNAL_ERROR! : errorLabel(code, message, response.status);
  return new ApiError(response.status, code, label, details, requestId, title);
}

// request: Gọi API kèm Bearer token. Tự refresh 1 lần khi 401 rồi thử lại yêu cầu.
async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const requestSignal = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(30_000)]);
  const send = async (): Promise<Response> => {
    const headers: Record<string, string> = {};
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    return sendRequest(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: requestSignal
    });
  };

  let response = await send();
  if (response.status === 401 && refreshHandler) {
    const fresh = await refreshHandler();
    if (fresh) {
      response = await send();
    } else {
      onUnauthorized?.();
      throw await parseError(response);
    }
  }
  if (!response.ok) throw await parseError(response, method === 'GET' ? loadTitle(path) : undefined);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>('GET', path, undefined, signal),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body),
  delete: <T>(path: string) => request<T>('DELETE', path)
};

// login: POST /api/v1/auth/login?useCookies=false — nhận token trong body thay vì cookie.
export async function login(email: string, password: string) {
  const response = await sendRequest(`${BASE_URL}/auth/login?useCookies=false`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  if (!response.ok) throw await parseError(response);
  return (await response.json()) as {
    tokenType: string;
    accessToken: string;
    expiresIn: number;
    refreshToken: string;
  };
}

// refresh: POST /api/v1/auth/refresh — làm mới access token.
export async function refresh(refreshToken: string) {
  const response = await sendRequest(`${BASE_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken })
  });
  if (!response.ok) throw await parseError(response);
  return (await response.json()) as {
    tokenType: string;
    accessToken: string;
    expiresIn: number;
    refreshToken: string;
  };
}
