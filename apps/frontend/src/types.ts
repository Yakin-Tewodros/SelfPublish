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
export type Review = {
  id: string;
  rating: number;
  comment?: string | null;
  createdAt: string;
  user: { name: string };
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
  reviews?: Review[];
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
  | 'blocked'
  | 'notFound';
