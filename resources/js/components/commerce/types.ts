/** Shapes of the commerce JsonResources (app/Http/Resources/Commerce). Money is integer poisha. */
export type StockState = {
    on_hand: number;
    reserved: number;
    available: number;
    state: 'in' | 'low' | 'out';
    low_variants: number;
    out_variants: number;
};

export type Variant = {
    id: string;
    product_id: string;
    sku: string | null;
    title: string;
    options: Record<string, string>;
    price_minor: number;
    price_formatted: string;
    compare_at_price_minor: number | null;
    stock_qty: number;
    reserved_qty: number;
    available: number;
    track_stock: boolean;
    is_active: boolean;
    is_default: boolean;
    position: number;
    waitlist_count?: number;
    product?: {
        id: string;
        name: string;
        status: string;
        image_url: string | null;
    };
};

export type ProductImage = {
    id: string;
    url: string;
    alt: string | null;
    variant_id: string | null;
    media_asset_id: string | null;
    position: number;
};

export type AiFact = { label: string; value: string | null };

export type Product = {
    id: string;
    name: string;
    name_en: string | null;
    description: string | null;
    sku: string | null;
    status: 'active' | 'draft' | 'archived';
    category_id: string | null;
    category: string | null;
    tags: string[];
    option_names: string[];
    price_minor: number | null;
    price_max_minor: number | null;
    compare_at_price_minor: number | null;
    cost_price_minor: number | null;
    min_price_minor: number | null;
    ai_negotiation: boolean;
    hide_when_sold_out: boolean;
    low_stock_alert: boolean;
    low_stock_threshold: number | null;
    ai_facts: AiFact[];
    image_url: string | null;
    images_count: number | null;
    variant_count: number | null;
    stock: StockState | null;
    ai_readiness: {
        score: number;
        ready: boolean;
        checks: { key: string; ok: boolean }[];
    } | null;
    variants?: Variant[];
    images?: ProductImage[];
    created_at: string;
    updated_at: string;
};

export type Category = {
    id: string;
    name: string;
    name_en: string | null;
    synonyms: string[];
    position: number;
    products_count?: number;
};

export type InventoryItem = Variant & {
    product_name: string;
    product_status: string;
    image_url: string | null;
    reorder_level: number;
    waitlist_count: number;
    sold_30d: number;
    days_of_cover: number | null;
    stock_status: 'in' | 'low' | 'out' | 'untracked';
};

export type StockMovement = {
    id: string;
    reason: string;
    delta: number;
    reserved_delta: number;
    on_hand_after: number;
    note: string | null;
    actor_type: string;
    actor_name?: string | null;
    product_name?: string | null;
    variant_title?: string | null;
    order_number?: number | null;
    created_at: string;
};

export type CommerceSettings = {
    low_stock_threshold: number;
    stock_rules: Record<string, boolean>;
    free_delivery_threshold_minor: number | null;
    free_delivery_inside_dhaka_only: boolean;
    advance_for_high_risk: boolean;
    order_prefix: string;
    invoice_size: 'a4' | 'a5';
    return_window_days: number;
    auto_cancel_hours: number | null;
};

export type OrderStatus =
    | 'draft'
    | 'confirmed'
    | 'packed'
    | 'shipped'
    | 'delivered'
    | 'cancelled'
    | 'returned';

export type OrderItem = {
    id: string;
    product_id: string | null;
    variant_id: string | null;
    product_name: string;
    variant_title: string | null;
    sku: string | null;
    image_url: string | null;
    unit_price_minor: number;
    quantity: number;
    line_total_minor: number;
};

export type OrderEvent = {
    id: string;
    from_status: OrderStatus | null;
    to_status: OrderStatus;
    actor_type: string;
    actor?: { id: string; name: string } | null;
    note: string | null;
    created_at: string;
};

export type Order = {
    id: string;
    number: number;
    display_number: string;
    status: OrderStatus;
    next_statuses: OrderStatus[];
    is_editable: boolean;
    source: string;
    channel: string | null;
    payment_method: string;
    payment_status: 'unpaid' | 'paid' | 'refunded';
    confirmation_method: string | null;
    customer: {
        contact_id: string | null;
        name: string;
        phone: string;
        phone_local: string;
        address: string;
        district: string | null;
        district_label: string | null;
        area: string | null;
        area_label: string | null;
    };
    conversation_id: string | null;
    delivery_zone_id: string | null;
    delivery_zone?: {
        id: string;
        name: string;
        kind: string;
        min_days: number | null;
        max_days: number | null;
    } | null;
    subtotal_minor: number;
    delivery_charge_minor: number;
    discount_minor: number;
    total_minor: number;
    advance_paid_minor: number;
    cod_amount_minor: number;
    note: string | null;
    internal_note: string | null;
    cancel_reason: string | null;
    created_by_type: string;
    created_by?: { id: string; name: string } | null;
    items_count?: number;
    items_quantity?: number;
    first_item_name?: string | null;
    items?: OrderItem[];
    events?: OrderEvent[];
    confirmed_at: string | null;
    packed_at: string | null;
    shipped_at: string | null;
    delivered_at: string | null;
    cancelled_at: string | null;
    returned_at: string | null;
    created_at: string;
};

export type Zone = {
    id: string;
    kind: 'inside_dhaka' | 'outside_dhaka' | 'district' | 'area';
    district: string | null;
    name: string;
    description: string | null;
    areas: string[];
    charge_minor: number;
    per_kg_minor: number;
    cod_fee_bps: number;
    min_days: number | null;
    max_days: number | null;
    is_active: boolean;
    position: number;
};

export type Geo = {
    districts: { value: string; bn: string; en: string }[];
    areas: { value: string; bn: string; en: string; district: string }[];
};

export type CustomerSummary = {
    id: string;
    name: string;
    phone: string | null;
    phone_local: string | null;
    address: string | null;
    district: string | null;
    area: string | null;
    avatar_url: string | null;
    orders_count: number;
    delivered_count: number;
    returned_count: number;
};

/** Laravel length-aware paginator wrapped in a resource collection. */
export type Paginated<T> = {
    data: T[];
    meta: {
        current_page: number;
        last_page: number;
        total: number;
        from: number | null;
        to: number | null;
        per_page: number;
    };
};
