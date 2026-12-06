export type TransactionType = 'EXPENSE' | 'INCOME';

export interface Category {
  id: number;
  name: string;
  type: TransactionType;
  emoji: string;
  color: string;
  isDefault: number; // 1 = built-in (no rename/delete), 0 = custom
  sortOrder: number;
  budgetLimit?: number | null; // major units (e.g. 5000 EGP)
  budgetLimitMinor?: number | null; // minor units (e.g. 500000 cents)
  createdAt: string;
  updatedAt?: string | null;
}

export type IncomeCategory = Category;

export interface Transaction {
  id: number;
  uuid?: string;
  accountId: number;
  categoryId: number;
  type: TransactionType;
  amountMinor: number;
  currencyCode: string;
  title: string | null;
  note: string | null;
  transactionDate: string;
  createdAt: string;
  updatedAt: string | null;
  deletedAt: string | null;
}

export interface TransactionItem {
  id: number;
  transactionId: number;
  categoryId: number | null;
  name: string;
  amountMinor: number;
  quantity: number | null;
  note: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string | null;
}

export interface SubExpense {
  id: number;
  expenseId: number;
  title: string;
  amount: number;
  sortOrder: number;
  categoryId?: number | null;
  categoryName?: string | null;
  categoryEmoji?: string | null;
  categoryColor?: string | null;
}

export interface SubExpenseInput {
  title: string;
  amount: number;
  categoryId?: number | null;
}

export interface Expense {
  id: number;
  price: number;
  category: string;
  note: string | null;
  createdAt: string;
  monthKey: string;
  accountId: number | null;
  subExpenses?: SubExpense[];
}

export interface Income {
  id: number;
  amount: number;
  category: string;
  note: string | null;
  createdAt: string;
  monthKey: string;
  accountId: number | null;
}

export type AccountType = 'cash' | 'bank_account' | 'e_wallet';

export interface Account {
  id: number;
  uuid?: string;
  name: string;
  type: AccountType;
  openingBalance: number;
  currentBalance: number;
  icon: string | null;
  color: string | null;
  isDefault: number; // 1 = cannot be deleted, only archived
  isPrimary: number; // 1 = favorite bank account shown on home screen
  isArchived: number; // 1 = archived (hidden from selectors)
  createdAt: string;
  updatedAt: string;
}

export interface Transfer {
  id: number;
  uuid?: string;
  fromAccountId: number;
  toAccountId: number;
  amount: number;
  feeAmount?: number;
  feeAccountId?: number | null;
  note: string | null;
  createdAt: string;
  monthKey: string;
  transferDate?: string;
  updatedAt?: string | null;
  deletedAt?: string | null;
}

export type ReminderMode = 'daily' | 'interval';

export interface ReminderSettings {
  enabled: boolean;
  mode: ReminderMode;
  dailyTime: string;      // HH:mm 24-hour format, e.g. "20:00"
  intervalHours: number;  // e.g. 2, 3, 4, 6, 8, 12
}

export interface Settings {
  currency: string;
  themeMode: 'dark' | 'light' | 'system';
  colorPalette?: string;
  customCategories: string[];
  customCategoryEmojis: Record<string, string>;
  homeAccountIds?: number[];
  reminder?: ReminderSettings;
  routineCategoryIds?: number[];
}

export interface HomeTransaction {
  id: number;
  type: 'expense' | 'income' | 'transfer' | 'loan' | 'loan_repayment';
  category: string;
  emoji: string;
  amount: number;
  feeAmount?: number;
  note: string | null;
  createdAt: string;
  accountId: number | null;
  fromAccountId?: number | null;
  toAccountId?: number | null;
  feeAccountId?: number | null;
  accountName: string;
  accountIcon: string | null;
  accountColor?: string | null;
  subExpenses?: SubExpense[];
  subItemId?: number | null;
  loanId?: number | null;
  contactName?: string | null;
}

export type LoanType = 'BORROWED' | 'LENT';
export type LoanStatus = 'PENDING' | 'PARTIAL' | 'SETTLED';

export interface Loan {
  id: number;
  uuid?: string;
  type: LoanType;
  contactName: string;
  amount: number;
  currencyCode: string;
  accountId: number;
  accountName?: string;
  note: string | null;
  loanDate: string;
  paidAmount: number;
  status: LoanStatus;
  repayments?: LoanRepayment[];
  createdAt: string;
}

export interface LoanRepayment {
  id: number;
  loanId: number;
  amount: number;
  accountId: number;
  accountName?: string;
  note: string | null;
  repaymentDate: string;
  createdAt: string;
}

export interface MonthSummary {
  monthKey: string;
  totalSpent: number;
  totalIncome: number;
  count: number;
}

export interface UserProfile {
  id: number;
  uuid: string;
  name: string;
  dbFileName: string;
  createdAt: string;
  updatedAt: string | null;
}

export type PinLength = 4 | 6;

export interface AppLockConfig {
  pinEnabled: boolean;
  biometricEnabled: boolean;
  pinLength: PinLength;
}

export interface BiometricStatus {
  isModuleAvailable: boolean;
  hasHardware: boolean;
  isEnrolled: boolean;
  label: string;
}
