export type Role = 'ADMIN' | 'AUTHOR' | 'READER';
export type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
  accountStatus?: string;
  blockReason?: string | null;
};
export type AuthResponse = User & { token?: string; pendingApproval?: boolean };
export type AdminOrder = {
  id: string;
  total: number;
  status: string;
  createdAt: string;
  reader: { name: string; email: string };
  items: { book: { title: string } }[];
};
export type ReviewReply = {
  id: string;
  body: string;
  createdAt: string;
  user: { id: string; name: string; role: Role };
};
export type Review = {
  id: string;
  rating: number;
  comment?: string | null;
  createdAt: string;
  user: { id?: string; name: string; role?: Role };
  replies?: ReviewReply[];
};
export type SupportMessage = {
  id: string;
  userId: string;
  senderId: string;
  body: string;
  seenByAdmin: boolean;
  createdAt: string;
  sender: { id: string; name: string; role: Role };
};
export type SupportThreadSummary = {
  user: { id: string; name: string; email: string; role: Role };
  lastMessage: SupportMessage;
  unreadCount: number;
  totalMessages: number;
};
export type Category = { id: string; name: string; slug: string };
export type Book = {
  id: string;
  title: string;
  description: string;
  price: number;
  status: string;
  createdAt: string;
  author: { id?: string; name: string };
  category?: Category | null;
  originalFilename?: string;
  coverUrl?: string | null;
  rejectionNote?: string | null;
  rejectionSeen?: boolean;
  featured?: boolean;
  reviews?: Review[];
  salesCount?: number;
  revenue?: number;
  reviewCount?: number;
  averageRating?: number | null;
};
export type AuthorSummary = {
  id: string;
  name: string;
  bio?: string | null;
  createdAt: string;
  bookCount: number;
  salesCount?: number;
  reviewCount?: number;
  averageRating?: number | null;
  latestBookAt?: string | null;
};
export type AuthorProfile = {
  id: string;
  name: string;
  bio?: string | null;
  createdAt: string;
  books: Book[];
};
export type Bookmark = {
  id: string;
  bookId: string;
  pageNumber: number;
  label?: string | null;
  createdAt: string;
};
export type ReadingProgressInfo = {
  pageNumber: number;
  totalPages?: number | null;
  updatedAt: string;
};
export type LibraryItem = {
  book: Book;
  purchasedAt: string;
  progress?: ReadingProgressInfo | null;
};
export type View =
  | 'home'
  | 'browse'
  | 'authors'
  | 'authorProfile'
  | 'detail'
  | 'login'
  | 'signup'
  | 'library'
  | 'author'
  | 'upload'
  | 'admin'
  | 'read'
  | 'contact'
  | 'tos'
  | 'privacy'
  | 'settings'
  | 'blocked'
  | 'notFound';
