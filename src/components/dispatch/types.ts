export interface OrderService {
  id?: string;
  name: string;
  price: number;
  notes?: string | null;
}

export interface Order {
  id: string;
  trackingNumber: string;
  externalRef: string | null;
  source: string;
  status: string;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string | null;
  deliveryAddress: string;
  postcode: string;
  description: string | null;
  notes: string | null;
  sellingPrice: number | null;
  deliverySequence: number | null;
  latitude: number | null;
  longitude: number | null;
  driver: { name: string } | null;
  route: { name: string; date?: string } | null;
  services: OrderService[];
  deliveredAt: string | null;
  failureReason: string | null;
  scheduledFor: string | null;
  attempts: number;
  lastAttemptAt: string | null;
  lastAttemptBy: string | null;
  amountToCollect: number | null;
  amountCollected: number | null;
  paymentMethod: string | null;
  paymentCollectedAt: string | null;
  rating: number | null;
  createdAt: string;
}

export interface Driver {
  id: string;
  name: string;
  email: string;
  active: boolean;
}

export interface Vehicle {
  id: string;
  registration: string;
  make: string;
  model: string;
}

/** The fields the edit form needs. */
export type EditableOrder = Pick<
  Order,
  "id" | "trackingNumber" | "customerName" | "deliveryAddress" | "postcode" | "description" | "customerEmail" | "customerPhone" | "sellingPrice" | "notes" | "externalRef" | "amountToCollect" | "paymentCollectedAt" | "scheduledFor"
> & { services?: { name: string; price: number }[] };
