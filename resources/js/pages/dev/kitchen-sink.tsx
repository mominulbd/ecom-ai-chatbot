import { Head } from '@inertiajs/react';
import {
    Bot,
    MessageCircle,
    MoreHorizontal,
    Package,
    Pencil,
    Plus,
    ShoppingBag,
    Sparkles,
    Trash2,
    Upload,
    Users,
} from 'lucide-react';
import * as React from 'react';
import {
    Alert,
    AlertAction,
    Avatar,
    AvatarGroup,
    Badge,
    Button,
    Card,
    CardAction,
    CardDescription,
    CardHeader,
    CardTitle,
    CardTitles,
    ChannelBadge,
    ChannelLogo,
    Checkbox,
    Combobox,
    CountBadge,
    DatePicker,
    DateRangePicker,
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
    EmptyState,
    ErrorState,
    Field,
    FileDropzone,
    FileUploadRow,
    IconButton,
    Input,
    InputOTP,
    InputOTPGroup,
    InputOTPSeparator,
    InputOTPSlot,
    KpiCard,
    LoadMore,
    OrderStatusChip,
    PageHeader,
    Pagination,
    PasswordInput,
    Popover,
    PopoverContent,
    PopoverTrigger,
    Progress,
    RadioGroup,
    RadioGroupItem,
    SearchInput,
    SectionHeader,
    SegmentedControl,
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
    Sheet,
    SheetBody,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
    Skeleton,
    SkeletonListItem,
    StatusPill,
    Stepper,
    Switch,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
    TableSelectCell,
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
    TagInput,
    Textarea,
    toast,
    Tooltip,
    useRowSelection,
} from '@/components/ui';
import type { DateRange, SortDirection } from '@/components/ui';
import { useLocale } from '@/i18n';
import {
    formatBDT,
    formatDate,
    formatNumber,
    formatRelative,
    formatTime,
} from '@/lib/format';

/** Local-only gallery of every UI kit component (route: /dev/kitchen-sink). */
export default function KitchenSink() {
    const locale = useLocale();
    const [seg, setSeg] = React.useState<'today' | 'week' | 'month'>('today');
    const [tags, setTags] = React.useState(['শাড়ি', 'জামদানি']);
    const [combo, setCombo] = React.useState<string | null>('dhaka');
    const [date, setDate] = React.useState<Date | undefined>(new Date());
    const [range, setRange] = React.useState<DateRange | undefined>({
        from: new Date(Date.now() - 6 * 864e5),
        to: new Date(),
    });
    const [page, setPage] = React.useState(3);
    const [sort, setSort] = React.useState<SortDirection>('desc');
    const orders = [
        {
            id: 'EC-10482',
            customer: 'রাকিব হাসান',
            channel: 'messenger',
            total: 345000,
            status: 'confirmed' as const,
        },
        {
            id: 'EC-10481',
            customer: 'নুসরাত জাহান',
            channel: 'instagram',
            total: 1250000,
            status: 'shipped' as const,
        },
        {
            id: 'EC-10480',
            customer: 'তানভীর ইসলাম',
            channel: 'whatsapp',
            total: 89000,
            status: 'pending' as const,
        },
        {
            id: 'EC-10479',
            customer: 'Farhana Akter',
            channel: 'tiktok',
            total: 4200000,
            status: 'delivered' as const,
        },
    ];
    const sel = useRowSelection(orders.map((o) => o.id));

    return (
        <>
            <Head title="Kitchen sink" />
            <PageHeader
                title="UI kit"
                description={`${formatDate(new Date(), locale)} · ${formatTime(new Date(), locale)} · ${formatBDT(12480000, locale)} · ${formatRelative(Date.now() - 5 * 60_000, locale)}`}
                actions={
                    <>
                        <Button variant="secondary" leadingIcon={<Upload />}>
                            Export
                        </Button>
                        <Button
                            leadingIcon={<Plus />}
                            onClick={() =>
                                toast.success('অর্ডার সেভ হয়েছে', {
                                    description: '#EC-10482 কনফার্ম করা হয়েছে',
                                })
                            }
                        >
                            Toast
                        </Button>
                    </>
                }
            />

            <Section title="Buttons">
                <div className="flex flex-wrap items-center gap-2">
                    <Button>Primary</Button>
                    <Button variant="secondary">Secondary</Button>
                    <Button variant="ghost">Ghost</Button>
                    <Button variant="danger">Danger</Button>
                    <Button variant="ai" leadingIcon={<Sparkles />}>
                        AI
                    </Button>
                    <Button variant="link">Link</Button>
                    <Button loading>Loading</Button>
                    <Button disabled>Disabled</Button>
                    <Button size="sm">Small</Button>
                    <Button size="lg">Large</Button>
                    <IconButton
                        label="Edit"
                        icon={<Pencil />}
                        variant="secondary"
                    />
                    <IconButton label="More" icon={<MoreHorizontal />} />
                    <IconButton
                        label="Delete"
                        icon={<Trash2 />}
                        variant="danger"
                        size="sm"
                    />
                </div>
            </Section>

            <Section title="Inputs">
                <div className="grid gap-4 md:grid-cols-2">
                    <Field label="ইমেইল" hint="আমরা কারো সাথে শেয়ার করি না">
                        <Input
                            placeholder="name@gmail.com"
                            leadingIcon={<MessageCircle />}
                        />
                    </Field>
                    <Field label="পাসওয়ার্ড" error="পাসওয়ার্ড ভুল হয়েছে">
                        <PasswordInput defaultValue="secret12" />
                    </Field>
                    <Field label="মোবাইল নম্বর">
                        <Input prefix="+880" placeholder="1712-345678" />
                    </Field>
                    <Field label="Disabled">
                        <Input disabled value="Read only" readOnly />
                    </Field>
                    <Field label="নোট">
                        <Textarea
                            maxLength={500}
                            showCount
                            formatCount={(c, m) =>
                                `${formatNumber(c)} / ${formatNumber(m)}`
                            }
                            placeholder="লিখুন…"
                        />
                    </Field>
                    <div className="flex flex-col gap-4">
                        <SearchInput placeholder="খুঁজুন…" shortcut />
                        <SearchInput size="sm" placeholder="Search" />
                        <Select defaultValue="cod">
                            <SelectTrigger>
                                <SelectValue placeholder="পেমেন্ট" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem
                                    value="cod"
                                    description="ডেলিভারির সময়"
                                >
                                    ক্যাশ অন ডেলিভারি
                                </SelectItem>
                                <SelectItem value="bkash">bKash</SelectItem>
                                <SelectItem value="nagad">Nagad</SelectItem>
                            </SelectContent>
                        </Select>
                        <Combobox
                            value={combo}
                            onValueChange={setCombo}
                            searchPlaceholder="জেলা খুঁজুন"
                            emptyText="পাওয়া যায়নি"
                            options={[
                                {
                                    value: 'dhaka',
                                    label: 'ঢাকা',
                                    keywords: ['dhaka'],
                                },
                                {
                                    value: 'ctg',
                                    label: 'চট্টগ্রাম',
                                    keywords: ['chittagong'],
                                },
                                {
                                    value: 'sylhet',
                                    label: 'সিলেট',
                                    keywords: ['sylhet'],
                                },
                            ]}
                        />
                    </div>
                    <TagInput
                        value={tags}
                        onChange={setTags}
                        placeholder="ট্যাগ যোগ করুন"
                    />
                    <div className="flex flex-wrap gap-3">
                        <DatePicker value={date} onChange={setDate} />
                        <DateRangePicker
                            value={range}
                            onChange={setRange}
                            presetLabel="গত ৭ দিন"
                            presets={[
                                {
                                    key: '7d',
                                    label: 'গত ৭ দিন',
                                    range: () => ({
                                        from: new Date(Date.now() - 6 * 864e5),
                                        to: new Date(),
                                    }),
                                },
                            ]}
                        />
                    </div>
                </div>
            </Section>

            <Section title="Selection controls">
                <div className="flex flex-wrap gap-10">
                    <div className="flex flex-col gap-3">
                        <Checkbox label="৩০ দিন মনে রাখুন" defaultChecked />
                        <Checkbox
                            label="Indeterminate"
                            checked="indeterminate"
                        />
                        <Checkbox label="Disabled" disabled />
                    </div>
                    <RadioGroup defaultValue="a">
                        <RadioGroupItem
                            value="a"
                            label="বাংলা"
                            description="মেনু ও নোটিফিকেশন বাংলায়"
                        />
                        <RadioGroupItem value="b" label="English" />
                    </RadioGroup>
                    <div className="flex flex-col gap-3">
                        <Switch label="AI অটো-রিপ্লাই" tone="ai" defaultChecked />
                        <Switch label="Small" size="sm" />
                    </div>
                    <div className="flex flex-col gap-3">
                        <SegmentedControl
                            label="Period"
                            value={seg}
                            onValueChange={setSeg}
                            options={[
                                { value: 'today', label: 'আজ' },
                                { value: 'week', label: '৭ দিন' },
                                { value: 'month', label: '৩০ দিন' },
                            ]}
                        />
                        <InputOTP maxLength={6}>
                            <InputOTPGroup>
                                <InputOTPSlot index={0} />
                                <InputOTPSlot index={1} />
                                <InputOTPSlot index={2} />
                            </InputOTPGroup>
                            <InputOTPSeparator />
                            <InputOTPGroup>
                                <InputOTPSlot index={3} />
                                <InputOTPSlot index={4} />
                                <InputOTPSlot index={5} />
                            </InputOTPGroup>
                        </InputOTP>
                    </div>
                </div>
            </Section>

            <Section title="Badges, pills, avatars, channels">
                <div className="flex flex-wrap items-center gap-2">
                    {(
                        [
                            'neutral',
                            'brand',
                            'success',
                            'warning',
                            'danger',
                            'info',
                            'ai',
                        ] as const
                    ).map((tone) => (
                        <Badge key={tone} tone={tone} dot>
                            {tone}
                        </Badge>
                    ))}
                    <Badge tone="brand" onRemove={() => undefined}>
                        ফিল্টার
                    </Badge>
                    <CountBadge tone="brand">{formatNumber(24)}</CountBadge>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {(
                        [
                            'open',
                            'pending',
                            'resolved',
                            'snoozed',
                            'ai',
                            'human',
                        ] as const
                    ).map((s) => (
                        <StatusPill key={s} status={s} />
                    ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {(
                        [
                            'draft',
                            'pending',
                            'confirmed',
                            'processing',
                            'packed',
                            'shipped',
                            'delivered',
                            'returned',
                            'cancelled',
                        ] as const
                    ).map((s) => (
                        <OrderStatusChip key={s} status={s} />
                    ))}
                </div>
                <div className="flex flex-wrap items-center gap-4">
                    {(['xs', 'sm', 'md', 'lg', 'xl'] as const).map((s) => (
                        <Avatar
                            key={s}
                            size={s}
                            name="রাকিব হাসান"
                            channel={s === 'xs' ? null : 'messenger'}
                        />
                    ))}
                    <Avatar name="Nusrat Jahan" status="online" size="lg" />
                    <AvatarGroup
                        people={[
                            { name: 'Rakib' },
                            { name: 'Nusrat' },
                            { name: 'Tanvir' },
                            { name: 'Farhana' },
                            { name: 'Karim' },
                        ]}
                        formatCount={(n) => `+${formatNumber(n)}`}
                    />
                    {(
                        [
                            'messenger',
                            'facebook',
                            'instagram',
                            'whatsapp',
                            'tiktok',
                        ] as const
                    ).map((c) => (
                        <ChannelLogo key={c} channel={c} title={c} />
                    ))}
                    <ChannelBadge channel="whatsapp" />
                    <ChannelBadge channel="facebook_comment" label="FB কমেন্ট" />
                </div>
            </Section>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <KpiCard
                    label="কথোপকথন"
                    value={formatNumber(3482)}
                    delta="+১২.৫%"
                    trend="up"
                    comparison="গত সপ্তাহের তুলনায়"
                    icon={<MessageCircle />}
                />
                <KpiCard
                    label="AI রেজোলিউশন"
                    value="৭৮.৬%"
                    delta="+৪.১"
                    trend="up"
                    comparison="পয়েন্ট"
                    icon={<Bot />}
                    iconTone="ai"
                />
                <KpiCard
                    label="অর্ডার"
                    value={formatNumber(412)}
                    delta="-৩%"
                    trend="down"
                    comparison="গতকালের তুলনায়"
                    icon={<ShoppingBag />}
                />
                <KpiCard
                    label="আয়"
                    value={formatBDT(84635000)}
                    loading
                    icon={<Package />}
                />
            </div>

            <Card>
                <CardHeader>
                    <CardTitles>
                        <CardTitle>সাম্প্রতিক অর্ডার</CardTitle>
                        <CardDescription>
                            Table with sorting and row selection
                        </CardDescription>
                    </CardTitles>
                    <CardAction>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <IconButton
                                    label="More"
                                    icon={<MoreHorizontal />}
                                    size="sm"
                                    tooltip={false}
                                />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuLabel>অর্ডার</DropdownMenuLabel>
                                <DropdownMenuItem>
                                    <Pencil /> এডিট করুন
                                </DropdownMenuItem>
                                <DropdownMenuItem shortcut="⌘D">
                                    <Users /> কাস্টমার দেখুন
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem destructive>
                                    <Trash2 /> মুছে ফেলুন
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </CardAction>
                </CardHeader>
                <TableContainer>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableSelectCell
                                    as="th"
                                    checked={sel.headerState}
                                    onCheckedChange={sel.toggleAll}
                                    label="Select all"
                                />
                                <TableHead>অর্ডার</TableHead>
                                <TableHead>কাস্টমার</TableHead>
                                <TableHead
                                    sortable
                                    sortDirection={sort}
                                    onSort={() =>
                                        setSort(sort === 'asc' ? 'desc' : 'asc')
                                    }
                                    align="end"
                                >
                                    মোট
                                </TableHead>
                                <TableHead>স্ট্যাটাস</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {orders.map((o) => (
                                <TableRow
                                    key={o.id}
                                    selected={sel.isSelected(o.id)}
                                >
                                    <TableSelectCell
                                        checked={sel.isSelected(o.id)}
                                        onCheckedChange={(v) =>
                                            sel.toggle(o.id, v)
                                        }
                                        label={`Select ${o.id}`}
                                    />
                                    <TableCell className="font-mono-id text-secondary">
                                        #{o.id}
                                    </TableCell>
                                    <TableCell>
                                        <span className="flex items-center gap-3">
                                            <Avatar
                                                name={o.customer}
                                                channel={o.channel}
                                                tone="auto"
                                            />
                                            {o.customer}
                                        </span>
                                    </TableCell>
                                    <TableCell align="end">
                                        {formatBDT(o.total)}
                                    </TableCell>
                                    <TableCell>
                                        <OrderStatusChip status={o.status} />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
                <Pagination
                    page={page}
                    pageCount={12}
                    onPageChange={setPage}
                    summary={`${formatNumber(240)}-এর মধ্যে ${formatNumber(41)}–${formatNumber(60)}`}
                    formatNumber={(n) => formatNumber(n)}
                />
            </Card>

            <Section title="Feedback">
                <Alert
                    type="success"
                    title="অর্ডার কনফার্ম হয়েছে"
                    description="কাস্টমারকে মেসেঞ্জারে জানানো হয়েছে।"
                    onDismiss={() => undefined}
                />
                <Alert
                    type="warning"
                    title="Meta টোকেনের মেয়াদ ৩ দিনে শেষ হবে"
                    description="চ্যানেল আবার কানেক্ট করুন।"
                    action={<AlertAction>রিকানেক্ট</AlertAction>}
                />
                <Alert
                    type="error"
                    title="WhatsApp মেসেজ পাঠানো যায়নি"
                    description="২৪ ঘণ্টার উইন্ডো শেষ — টেমপ্লেট ব্যবহার করুন।"
                />
                <Alert
                    type="info"
                    title="নতুন ফিচার"
                    description="এখন TikTok কমেন্টেও AI উত্তর দেয়।"
                />
                <div className="grid gap-4 md:grid-cols-3">
                    <Progress
                        label="AI রিপ্লাই"
                        valueLabel="৩,৯১২ / ৫,০০০"
                        value={78}
                    />
                    <Progress
                        label="ঝুঁকি"
                        value={92}
                        tone="danger"
                        valueLabel="৯২%"
                    />
                    <Progress
                        label="Knowledge sync"
                        value={40}
                        tone="ai"
                        valueLabel="৪০%"
                    />
                </div>
                <Stepper
                    formatNumber={(n) => formatNumber(n)}
                    steps={[
                        { title: 'চ্যানেল', hint: 'সম্পন্ন', status: 'complete' },
                        { title: 'প্রোডাক্ট', hint: 'চলছে', status: 'current' },
                        { title: 'ডেলিভারি', status: 'upcoming' },
                        { title: 'AI টেস্ট', status: 'upcoming' },
                    ]}
                />
                <div className="grid gap-4 md:grid-cols-3">
                    <div className="rounded-lg border border-default bg-surface">
                        <EmptyState
                            title="কোনো অর্ডার নেই"
                            description="চ্যাট থেকে অর্ডার এলে এখানে দেখাবে।"
                            actions={
                                <>
                                    <Button variant="secondary">ইমপোর্ট</Button>
                                    <Button>নতুন অর্ডার</Button>
                                </>
                            }
                        />
                    </div>
                    <div className="rounded-lg border border-default bg-surface">
                        <ErrorState
                            title="লোড করা যায়নি"
                            description="ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।"
                            retryLabel="আবার চেষ্টা করুন"
                            onRetry={() => undefined}
                            code="ERR_NETWORK · req 8f2c"
                        />
                    </div>
                    <div className="flex flex-col gap-1 rounded-lg border border-default bg-surface p-2">
                        <SkeletonListItem />
                        <SkeletonListItem />
                        <Skeleton className="mx-3 h-3 w-1/2" />
                        <Skeleton shape="block" className="m-3 h-20" />
                    </div>
                </div>
                <FileDropzone
                    title="ফাইল টেনে আনুন বা ক্লিক করুন"
                    hint="CSV, XLSX · সর্বোচ্চ ১০ MB"
                    onFiles={() => undefined}
                >
                    <FileUploadRow
                        name="products-dec.csv"
                        progress={64}
                        progressLabel="৬৪%"
                        onRemove={() => undefined}
                    />
                </FileDropzone>
                <LoadMore hasMore onLoadMore={() => undefined}>
                    আরও দেখুন
                </LoadMore>
            </Section>

            <Section title="Overlays & tabs">
                <div className="flex flex-wrap gap-2">
                    <Dialog>
                        <DialogTrigger asChild>
                            <Button variant="secondary">Modal</Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>অর্ডার বাতিল করবেন?</DialogTitle>
                                <DialogDescription>
                                    কাস্টমারকে মেসেঞ্জারে জানানো হবে।
                                </DialogDescription>
                            </DialogHeader>
                            <DialogBody>
                                <Field label="কারণ">
                                    <Textarea rows={3} />
                                </Field>
                            </DialogBody>
                            <DialogFooter>
                                <Button variant="secondary">বাতিল</Button>
                                <Button variant="danger">অর্ডার বাতিল করুন</Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                    <Sheet>
                        <SheetTrigger asChild>
                            <Button variant="secondary">Drawer</Button>
                        </SheetTrigger>
                        <SheetContent>
                            <SheetHeader>
                                <SheetTitle>কাস্টমার</SheetTitle>
                                <SheetDescription>
                                    রাকিব হাসান · মেসেঞ্জার
                                </SheetDescription>
                            </SheetHeader>
                            <SheetBody>
                                <EmptyState size="sm" title="কোনো নোট নেই" />
                            </SheetBody>
                            <SheetFooter>
                                <Button>সেভ করুন</Button>
                            </SheetFooter>
                        </SheetContent>
                    </Sheet>
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button variant="secondary">Popover</Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-64 p-4 text-body">
                            পপওভার কনটেন্ট
                        </PopoverContent>
                    </Popover>
                    <Tooltip content="টুলটিপ">
                        <Button variant="ghost">Tooltip</Button>
                    </Tooltip>
                </div>
                <Tabs defaultValue="all">
                    <TabsList>
                        <TabsTrigger value="all" count={formatNumber(24)}>
                            সব
                        </TabsTrigger>
                        <TabsTrigger value="mine" count={formatNumber(5)}>
                            আমার
                        </TabsTrigger>
                        <TabsTrigger value="ai">AI</TabsTrigger>
                    </TabsList>
                    <TabsContent
                        value="all"
                        className="text-body text-secondary"
                    >
                        Underline tabs
                    </TabsContent>
                </Tabs>
                <Tabs defaultValue="all" variant="pill">
                    <TabsList>
                        <TabsTrigger value="all">সব</TabsTrigger>
                        <TabsTrigger value="open" count={formatNumber(12)}>
                            খোলা
                        </TabsTrigger>
                    </TabsList>
                </Tabs>
                <Tabs defaultValue="all" variant="contained">
                    <TabsList>
                        <TabsTrigger value="all">সব</TabsTrigger>
                        <TabsTrigger value="open" count={formatNumber(3)}>
                            খোলা
                        </TabsTrigger>
                    </TabsList>
                </Tabs>
            </Section>
        </>
    );
}

function Section({
    title,
    children,
}: {
    title: string;
    children: React.ReactNode;
}) {
    return (
        <Card>
            <SectionHeader title={title} size="sm" />
            {children}
        </Card>
    );
}

KitchenSink.layout = () => ({
    breadcrumbs: [{ label: 'Dev' }, { label: 'Kitchen sink' }],
});
