import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Minus,
  Package,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatArabicDateTime } from '../lib/labels';
import type {
  StaffItem,
  StudentItem,
  SupermarketDailyClosure,
  SupermarketProduct,
  SupermarketSale,
} from '../types';

interface SupermarketModuleProps {
  students: StudentItem[];
  staff: StaffItem[];
}

export const SupermarketModule: React.FC<SupermarketModuleProps> = ({
  students,
  staff,
}) => {
  const [subTab, setSubTab] = useState<'pos' | 'inventory' | 'sales'>('pos');
  const [products, setProducts] = useState<SupermarketProduct[]>([]);
  const [sales, setSales] = useState<SupermarketSale[]>([]);
  const [todayRevenue, setTodayRevenue] = useState(0);
  const [totalRevenue, setTotalRevenue] = useState(0);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [todayClosed, setTodayClosed] = useState(false);
  const [closures, setClosures] = useState<SupermarketDailyClosure[]>([]);
  const [closingBusy, setClosingBusy] = useState(false);
  const [closeNotice, setCloseNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // POS Cart State
  const [cart, setCart] = useState<Record<string, number>>({});
  const [buyerType, setBuyerType] = useState<'student' | 'staff' | 'cash'>('student');
  const [buyerId, setBuyerId] = useState('');
  const [buyerNameCustom, setBuyerNameCustom] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'student_account'>('cash');
  const [posError, setPosError] = useState<string | null>(null);
  const [posBusy, setPosBusy] = useState(false);
  const [receiptSale, setReceiptSale] = useState<SupermarketSale | null>(null);

  // Add Product Form State
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('مشروبات وعصائر');
  const [newPrice, setNewPrice] = useState('');
  const [newStock, setNewStock] = useState('30');
  const [newMinStock, setNewMinStock] = useState('10');
  const [invMessage, setInvMessage] = useState<string | null>(null);
  const [invError, setInvError] = useState<string | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        products: SupermarketProduct[];
        sales: SupermarketSale[];
        todayRevenue: number;
        totalRevenue: number;
        lowStockCount: number;
        todayClosed: boolean;
        closures: SupermarketDailyClosure[];
      }>('/api/supermarket/overview');
      setProducts(res.products || []);
      setSales(res.sales || []);
      setTodayRevenue(res.todayRevenue || 0);
      setTotalRevenue(res.totalRevenue || 0);
      setLowStockCount(res.lowStockCount || 0);
      setTodayClosed(Boolean(res.todayClosed));
      setClosures(res.closures || []);
    } catch (err) {
      console.error('Failed loading supermarket overview:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCloseDay = async () => {
    setClosingBusy(true);
    setCloseNotice(null);
    try {
      const res = await apiRequest<{
        closure: SupermarketDailyClosure;
        closures: SupermarketDailyClosure[];
      }>('/api/supermarket/close-day', { method: 'POST' });
      setTodayClosed(true);
      setClosures(res.closures || []);
      setCloseNotice(
        `تم إغلاق يومية اليوم وإرسال أرباح بقيمة ${res.closure.total_profit.toLocaleString('en-US')} ج.م فورًا إلى د. داليا.`
      );
    } catch (err) {
      setCloseNotice(err instanceof Error ? err.message : 'تعذر إرسال تقرير الأرباح');
    } finally {
      setClosingBusy(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const activeProducts = useMemo(
    () =>
      products.filter((p) => {
        if (!search.trim()) return true;
        const q = search.trim().toLowerCase();
        return `${p.code} ${p.name_ar} ${p.category}`.toLowerCase().includes(q);
      }),
    [products, search]
  );

  const cartItems = useMemo(() => {
    return Object.entries(cart)
      .map(([productId, qty]) => {
        const prod = products.find((p) => p.id === productId);
        if (!prod || qty <= 0) return null;
        return {
          product: prod,
          quantity: qty,
          lineTotal: Number((prod.price * qty).toFixed(2)),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [cart, products]);

  const cartTotal = useMemo(
    () => Number(cartItems.reduce((sum, item) => sum + item.lineTotal, 0).toFixed(2)),
    [cartItems]
  );

  const addToCart = (prod: SupermarketProduct) => {
    if (!prod.is_active || prod.stock <= 0) return;
    setPosError(null);
    setCart((prev) => {
      const current = prev[prod.id] || 0;
      if (current >= prod.stock) {
        setPosError(`الكمية المتاحة من "${prod.name_ar}" هي ${prod.stock} فقط`);
        return prev;
      }
      return { ...prev, [prod.id]: current + 1 };
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    setCart((prev) => {
      const next = (prev[productId] || 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      if (next > prod.stock) return prev;
      return { ...prev, [productId]: next };
    });
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0) {
      setPosError('يرجى اختيار صنف واحد على الأقل لإتمام الفاتورة');
      return;
    }
    if ((buyerType === 'student' || buyerType === 'staff') && !buyerId) {
      setPosError(buyerType === 'student' ? 'يرجى اختيار الطالب' : 'يرجى اختيار الموظف');
      return;
    }

    setPosBusy(true);
    setPosError(null);
    try {
      const res = await apiRequest<{ sale: SupermarketSale }>('/api/supermarket/sales', {
        method: 'POST',
        body: JSON.stringify({
          buyer_type: buyerType,
          buyer_id: buyerType === 'cash' ? undefined : buyerId,
          buyer_name: buyerType === 'cash' ? buyerNameCustom || 'عميل نقدي' : undefined,
          payment_method: paymentMethod,
          items: cartItems.map((i) => ({
            product_id: i.product.id,
            quantity: i.quantity,
          })),
        }),
      });
      setCart({});
      setBuyerId('');
      setBuyerNameCustom('');
      setReceiptSale(res.sale);
      await loadOverview();
    } catch (err) {
      setPosError(err instanceof Error ? err.message : 'تعذر إتمام عملية البيع');
    } finally {
      setPosBusy(false);
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setInvError(null);
    setInvMessage(null);
    try {
      await apiRequest('/api/supermarket/products', {
        method: 'POST',
        body: JSON.stringify({
          code: newCode,
          name_ar: newName,
          category: newCategory,
          price: Number(newPrice),
          stock: Number(newStock),
          min_stock: Number(newMinStock),
        }),
      });
      setNewCode('');
      setNewName('');
      setNewPrice('');
      setInvMessage('تمت إضافة الصنف الجديد إلى مخزون السوبر ماركت.');
      await loadOverview();
    } catch (err) {
      setInvError(err instanceof Error ? err.message : 'تعذر إضافة الصنف');
    }
  };

  const handleQuickRestock = async (prod: SupermarketProduct, addQty: number) => {
    setInvError(null);
    setInvMessage(null);
    const nextStock = Math.max(0, prod.stock + addQty);
    try {
      await apiRequest(`/api/supermarket/products/${prod.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ stock: nextStock }),
      });
      setInvMessage(`تم تحديث رصيد "${prod.name_ar}" إلى ${nextStock}.`);
      await loadOverview();
    } catch (err) {
      setInvError(err instanceof Error ? err.message : 'تعذر تحديث المخزون');
    }
  };

  const toggleProductActive = async (prod: SupermarketProduct) => {
    await apiRequest(`/api/supermarket/products/${prod.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active: !prod.is_active }),
    });
    await loadOverview();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#E2E5E1] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#14452F]">نظام السوبر ماركت والمقصف المدرسي</h2>
          <p className="text-xs text-slate-600 mt-1">
            نقطة البيع المباشرة للطلاب والموظفين، إدارة المخزون والأصناف، وإصدار الفواتير الرسمية بشعار المدرسة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('pos')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold rounded-lg whitespace-nowrap ${
              subTab === 'pos'
                ? 'bg-[#14452F] text-white'
                : 'bg-[#FAF9F6] text-[#14452F] border border-[#D8DDD8]'
            }`}
          >
            <ShoppingCart className="w-4 h-4" />
            نقطة البيع (POS)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('inventory')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold rounded-lg whitespace-nowrap ${
              subTab === 'inventory'
                ? 'bg-[#14452F] text-white'
                : 'bg-[#FAF9F6] text-[#14452F] border border-[#D8DDD8]'
            }`}
          >
            <Package className="w-4 h-4" />
            المخزون والأصناف ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('sales')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold rounded-lg whitespace-nowrap ${
              subTab === 'sales'
                ? 'bg-[#14452F] text-white'
                : 'bg-[#FAF9F6] text-[#14452F] border border-[#D8DDD8]'
            }`}
          >
            <Receipt className="w-4 h-4" />
            سجل الفواتير ({sales.length})
          </button>
          <button
            type="button"
            disabled={closingBusy}
            onClick={handleCloseDay}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold rounded-lg whitespace-nowrap bg-[#C5A059] text-[#14241C] hover:bg-[#D4B475] disabled:opacity-60"
          >
            {closingBusy
              ? 'جاري الإرسال...'
              : todayClosed
              ? 'تحديث وإرسال أرباح اليوم لـ د. داليا'
              : 'إغلاق اليوم وإرسال الأرباح لـ د. داليا'}
          </button>
        </div>
      </div>

      {closeNotice && (
        <div className="p-3.5 bg-[#14452F]/5 border border-[#14452F]/25 rounded-xl text-xs font-bold text-[#14452F]">
          {closeNotice}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-600">مبيعات اليوم</p>
          <p className="text-2xl font-bold text-[#14452F] font-mono-num mt-2">
            {todayRevenue.toLocaleString('en-US')} <span className="text-xs font-normal">ج.م</span>
          </p>
        </div>
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-600">إجمالي المبيعات</p>
          <p className="text-2xl font-bold text-[#14452F] font-mono-num mt-2">
            {totalRevenue.toLocaleString('en-US')} <span className="text-xs font-normal">ج.م</span>
          </p>
        </div>
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-600">الأصناف المتاحة</p>
          <p className="text-2xl font-bold text-[#14452F] font-mono-num mt-2">
            {products.filter((p) => p.is_active).length}
          </p>
        </div>
        <div className="bg-white border border-[#E2E5E1] rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-600">تنبيهات نقص المخزون</p>
          <p
            className={`text-2xl font-bold font-mono-num mt-2 ${
              lowStockCount > 0 ? 'text-amber-700' : 'text-[#14452F]'
            }`}
          >
            {lowStockCount}
          </p>
        </div>
      </div>

      {/* POS Sub-tab */}
      {subTab === 'pos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Product Picker */}
          <div className="lg:col-span-7 bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h3 className="text-base font-bold text-[#14452F]">قائمة الأصناف</h3>
              <div className="relative sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="بحث بالكود أو اسم الصنف..."
                  className="w-full pr-9 pl-3 py-2 text-xs border border-[#D8DDD8] rounded-lg"
                />
              </div>
            </div>

            {loading ? (
              <div className="py-12 text-center text-sm text-slate-500">جاري تحميل الأصناف...</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeProducts
                  .filter((p) => p.is_active)
                  .map((p) => {
                    const outOfStock = p.stock <= 0;
                    const lowStock = p.stock <= p.min_stock;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={outOfStock}
                        onClick={() => addToCart(p)}
                        className={`text-right p-4 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                          outOfStock
                            ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                            : 'bg-[#FAF9F6] border-[#E2E5E1] hover:border-[#14452F] hover:bg-white'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-mono-num text-slate-500">
                            {p.code} · {p.category}
                          </p>
                          <p className="text-sm font-bold text-[#14241C] truncate mt-0.5">
                            {p.name_ar}
                          </p>
                          <p
                            className={`text-[11px] font-mono-num mt-1 ${
                              outOfStock
                                ? 'text-red-700 font-bold'
                                : lowStock
                                ? 'text-amber-700 font-semibold'
                                : 'text-slate-500'
                            }`}
                          >
                            الرصيد: {p.stock}
                          </p>
                        </div>
                        <div className="text-left shrink-0">
                          <span className="inline-block px-2.5 py-1 bg-[#14452F] text-white text-xs font-bold font-mono-num rounded-md">
                            {p.price} ج.م
                          </span>
                        </div>
                      </button>
                    );
                  })}
              </div>
            )}
          </div>

          {/* Cart & Checkout */}
          <form
            onSubmit={handleCheckout}
            className="lg:col-span-5 bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-4 h-fit"
          >
            <div className="flex items-center justify-between border-b border-[#ECEEEB] pb-3">
              <h3 className="text-base font-bold text-[#14452F] flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-[#C5A059]" />
                سلة المشتريات والفاتورة
              </h3>
              {cartItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart({})}
                  className="text-xs text-red-700 hover:underline flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  إفراغ
                </button>
              )}
            </div>

            {posError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-semibold text-red-800">
                {posError}
              </div>
            )}

            {cartItems.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-[#D8DDD8] rounded-lg">
                اضغط على أي صنف من القائمة لإضافته إلى الفاتورة.
              </div>
            ) : (
              <div className="divide-y divide-[#ECEEEB] border border-[#ECEEEB] rounded-lg max-h-60 overflow-y-auto">
                {cartItems.map(({ product, quantity, lineTotal }) => (
                  <div key={product.id} className="p-3 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-[#14241C] truncate">{product.name_ar}</p>
                      <p className="text-slate-500 font-mono-num">
                        {product.price} × {quantity} = {lineTotal} ج.م
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCartQty(product.id, -1)}
                        className="p-1 bg-[#F4F5F3] rounded hover:bg-[#E7EAE7]"
                      >
                        <Minus className="w-3.5 h-3.5 text-[#14452F]" />
                      </button>
                      <span className="font-mono-num font-bold w-5 text-center">{quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(product.id, 1)}
                        className="p-1 bg-[#F4F5F3] rounded hover:bg-[#E7EAE7]"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#14452F]" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-3 pt-2 border-t border-[#ECEEEB]">
              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">نوع المشتري</label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['student', 'طالب'],
                      ['staff', 'موظف'],
                      ['cash', 'نقدي عام'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        setBuyerType(val);
                        setBuyerId('');
                      }}
                      className={`py-2 text-xs font-bold rounded-lg border ${
                        buyerType === val
                          ? 'bg-[#14452F] text-white border-[#14452F]'
                          : 'bg-white text-[#14241C] border-[#D4D9D4]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {buyerType === 'student' && (
                <select
                  value={buyerId}
                  onChange={(e) => setBuyerId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg bg-white"
                >
                  <option value="">-- اختر الطالب --</option>
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.full_name} ({st.class_name} · {st.section_name_ar})
                    </option>
                  ))}
                </select>
              )}

              {buyerType === 'staff' && (
                <select
                  value={buyerId}
                  onChange={(e) => setBuyerId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg bg-white"
                >
                  <option value="">-- اختر الموظف --</option>
                  {staff.map((stf) => (
                    <option key={stf.id} value={stf.id}>
                      {stf.full_name} ({stf.role_name_ar})
                    </option>
                  ))}
                </select>
              )}

              {buyerType === 'cash' && (
                <input
                  type="text"
                  value={buyerNameCustom}
                  onChange={(e) => setBuyerNameCustom(e.target.value)}
                  placeholder="اسم العميل (اختياري، الافتراضي: عميل نقدي)"
                  className="w-full px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg"
                />
              )}

              <div>
                <label className="block text-xs font-bold text-[#14452F] mb-1">وسيلة الدفع</label>
                <select
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as 'cash' | 'card' | 'student_account')
                  }
                  className="w-full px-3 py-2 text-xs border border-[#D4D9D4] rounded-lg bg-white"
                >
                  <option value="cash">نقدي (كاش)</option>
                  <option value="card">بطاقة بنكية</option>
                  <option value="student_account">خصم من رصيد الطالب</option>
                </select>
              </div>
            </div>

            <div className="p-3.5 bg-[#FAF9F6] border border-[#C5A059]/60 rounded-lg flex items-center justify-between">
              <span className="text-sm font-bold text-[#14452F]">الإجمالي المطلوب</span>
              <span className="text-xl font-bold text-[#14452F] font-mono-num">
                {cartTotal.toLocaleString('en-US')} ج.م
              </span>
            </div>

            <button
              type="submit"
              disabled={posBusy || cartItems.length === 0}
              className="w-full py-3 bg-[#14452F] text-white text-sm font-bold rounded-lg hover:bg-[#0E3322] disabled:opacity-60"
            >
              {posBusy ? 'جاري إصدار الفاتورة...' : 'إتمام البيع وإصدار الفاتورة'}
            </button>
          </form>
        </div>
      )}

      {/* Inventory Sub-tab */}
      {subTab === 'inventory' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddProduct}
            className="lg:col-span-4 bg-white border border-[#E2E5E1] rounded-xl p-5 space-y-3 h-fit"
          >
            <h3 className="text-base font-bold text-[#14452F]">إضافة صنف جديد للمخزون</h3>
            {invError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                {invError}
              </div>
            )}
            {invMessage && (
              <div className="p-2.5 bg-[#14452F]/5 border border-[#14452F]/25 rounded-lg text-xs font-semibold text-[#14452F]">
                {invMessage}
              </div>
            )}
            <input
              type="text"
              required
              dir="ltr"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              placeholder="Product Code (e.g. SNK-01)"
              className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg text-left font-mono-num"
            />
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="اسم الصنف بالعربية..."
              className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg"
            />
            <input
              type="text"
              required
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="التصنيف (سندوتشات، مشروبات، أدوات مكتبية...)"
              className="w-full px-3 py-2 text-sm border border-[#D4D9D4] rounded-lg"
            />
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-[#14452F] mb-1">السعر (ج.م)</label>
                <input
                  type="number"
                  min={1}
                  step="0.5"
                  required
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm border border-[#D4D9D4] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#14452F] mb-1">الرصيد</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={newStock}
                  onChange={(e) => setNewStock(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm border border-[#D4D9D4] rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#14452F] mb-1">حد التنبيه</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={newMinStock}
                  onChange={(e) => setNewMinStock(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm border border-[#D4D9D4] rounded-lg font-mono-num"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 bg-[#14452F] text-white text-xs font-bold rounded-lg hover:bg-[#0E3322]"
            >
              حفظ وإضافة للمخزون
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#ECEEEB]">
              <h3 className="text-base font-bold text-[#14452F]">سجل الأصناف والمخزون الحالي</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="bg-[#FAF9F6] border-b border-[#E2E5E1] text-[#14452F] font-bold">
                    <th className="py-3 px-3">الكود</th>
                    <th className="py-3 px-3">الصنف</th>
                    <th className="py-3 px-3">التصنيف</th>
                    <th className="py-3 px-3">السعر</th>
                    <th className="py-3 px-3">الرصيد</th>
                    <th className="py-3 px-3">تغذية / إدارة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEB]">
                  {products.map((p) => {
                    const isLow = p.stock <= p.min_stock;
                    return (
                      <tr key={p.id} className="hover:bg-[#FAF9F6]">
                        <td className="py-3 px-3 font-mono-num font-bold text-[#14452F]">{p.code}</td>
                        <td className="py-3 px-3 font-bold text-[#14241C]">{p.name_ar}</td>
                        <td className="py-3 px-3 text-slate-600">{p.category}</td>
                        <td className="py-3 px-3 font-mono-num font-semibold">{p.price} ج.م</td>
                        <td className="py-3 px-3 font-mono-num">
                          <span
                            className={`inline-flex items-center gap-1 font-bold ${
                              isLow ? 'text-amber-700' : 'text-[#14452F]'
                            }`}
                          >
                            {isLow && <AlertTriangle className="w-3.5 h-3.5" />}
                            {p.stock}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleQuickRestock(p, 10)}
                              className="px-2.5 py-1 bg-[#14452F]/10 text-[#14452F] font-bold rounded"
                            >
                              +10
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickRestock(p, -1)}
                              className="px-2 py-1 bg-[#F4F5F3] text-slate-700 font-bold rounded"
                            >
                              -1
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleProductActive(p)}
                              className={`px-2.5 py-1 rounded font-semibold ${
                                p.is_active
                                  ? 'bg-white border border-[#D4D9D4] text-slate-700'
                                  : 'bg-red-50 text-red-700'
                              }`}
                            >
                              {p.is_active ? 'تعطيل' : 'تفعيل'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Sales History Sub-tab */}
      {subTab === 'sales' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#ECEEEB]">
              <h3 className="text-base font-bold text-[#14452F]">سجل مبيعات السوبر ماركت والفواتير</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="bg-[#FAF9F6] border-b border-[#E2E5E1] text-[#14452F] font-bold">
                    <th className="py-3 px-3">رقم الفاتورة</th>
                    <th className="py-3 px-3">المشتري</th>
                    <th className="py-3 px-3">الأصناف</th>
                    <th className="py-3 px-3">الإجمالي</th>
                    <th className="py-3 px-3">الدفع</th>
                    <th className="py-3 px-3">الكاشير</th>
                    <th className="py-3 px-3">التاريخ</th>
                    <th className="py-3 px-3">طباعة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEB]">
                  {sales.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                        لا توجد فواتير مبيعات مسجلة حتى الآن.
                      </td>
                    </tr>
                  ) : (
                    sales.map((s) => (
                      <tr key={s.id} className="hover:bg-[#FAF9F6]">
                        <td className="py-3 px-3 font-mono-num font-bold text-[#14452F]">
                          {s.receipt_number}
                        </td>
                        <td className="py-3 px-3 font-bold text-[#14241C]">{s.buyer_name}</td>
                        <td className="py-3 px-3 text-slate-600">
                          {s.items.map((i) => `${i.product_name} (${i.quantity})`).join('، ')}
                        </td>
                        <td className="py-3 px-3 font-mono-num font-bold text-[#14452F]">
                          {s.total_amount} ج.م
                        </td>
                        <td className="py-3 px-3 text-slate-600">
                          {s.payment_method === 'cash'
                            ? 'نقدي'
                            : s.payment_method === 'card'
                            ? 'بطاقة'
                            : 'حساب طالب'}
                        </td>
                        <td className="py-3 px-3 text-slate-600">{s.cashier_name}</td>
                        <td className="py-3 px-3 font-mono-num text-slate-500">
                          {formatArabicDateTime(s.created_at)}
                        </td>
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            onClick={() => setReceiptSale(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-[#C5A059] text-[#14452F] font-semibold rounded"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            إيصال
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Daily Profit Closures sent to Dr. Dalia */}
          <div className="bg-white border border-[#E2E5E1] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#ECEEEB]">
              <h3 className="text-base font-bold text-[#14452F]">سجل تقارير الأرباح اليومية المرسلة لـ د. داليا</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="bg-[#FAF9F6] border-b border-[#E2E5E1] text-[#14452F] font-bold">
                    <th className="py-3 px-3">التاريخ</th>
                    <th className="py-3 px-3">إجمالي الأرباح</th>
                    <th className="py-3 px-3">عدد الفواتير</th>
                    <th className="py-3 px-3">تفصيل التحصيل</th>
                    <th className="py-3 px-3">أُغلق بواسطة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEEB]">
                  {closures.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                        لم يتم إغلاق اليومية وإرسال الأرباح بعد.
                      </td>
                    </tr>
                  ) : (
                    closures.map((cl) => (
                      <tr key={cl.id}>
                        <td className="py-3 px-3 font-mono-num font-bold">{cl.closure_date}</td>
                        <td className="py-3 px-3 font-mono-num font-bold text-[#14452F]">
                          {cl.total_profit.toLocaleString('en-US')} ج.م
                        </td>
                        <td className="py-3 px-3 font-mono-num">{cl.sales_count}</td>
                        <td className="py-3 px-3 font-mono-num text-slate-600">
                          نقدي: {cl.cash_total} · بطاقة: {cl.card_total} · حساب طالب: {cl.student_account_total}
                        </td>
                        <td className="py-3 px-3 text-slate-600">{cl.closed_by_name}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Official Printable GHE Supermarket Receipt Modal */}
      {receiptSale && (
        <div className="fixed inset-0 z-50 bg-black/50 overflow-y-auto p-4 md:p-8 flex items-start justify-center">
          <div className="w-full max-w-[560px] bg-white rounded-xl shadow-2xl overflow-hidden print-only-container">
            <div className="no-print flex items-center justify-between px-5 py-3.5 bg-[#14452F] text-white">
              <h3 className="text-sm font-bold">إيصال مبيعات السوبر ماركت المدرسي</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-[#C5A059] text-[#14241C] rounded-lg"
                >
                  <Printer className="w-4 h-4" />
                  طباعة / PDF
                </button>
                <button type="button" onClick={() => setReceiptSale(null)}>
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 bg-[#FCFBF7] print-sheet">
              <div className="border-2 border-[#C5A059] p-5 bg-white space-y-4">
                <div className="text-center border-b border-[#ECEEEB] pb-3">
                  <img
                    src="/assets/aistudio/GHE_9e3deda9.jpeg"
                    alt="GHE"
                    className="w-16 h-16 mx-auto object-contain rounded-full mb-1.5"
                  />
                  <p dir="ltr" className="text-[11px] font-bold text-[#14452F]">
                    GREEN HEIGHTS EGYPT AMERICAN SCHOOLS
                  </p>
                  <h1 className="text-base font-bold text-[#14452F] mt-1">
                    إيصال مبيعات المقصف والسوبر ماركت المدرسي
                  </h1>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-[#FAF9F6] p-3 rounded border border-[#E2E5E1]">
                  <div>
                    <span className="text-slate-500">رقم الفاتورة: </span>
                    <strong className="font-mono-num text-[#14452F]">{receiptSale.receipt_number}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">التاريخ: </span>
                    <strong className="font-mono-num">
                      {formatArabicDateTime(receiptSale.created_at)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">المشتري: </span>
                    <strong>{receiptSale.buyer_name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">المسؤول: </span>
                    <strong>{receiptSale.cashier_name}</strong>
                  </div>
                </div>

                <table className="w-full text-right text-xs border-collapse border border-[#E2E5E1]">
                  <thead>
                    <tr className="bg-[#14452F] text-white">
                      <th className="py-2 px-3">الصنف</th>
                      <th className="py-2 px-3">الكمية</th>
                      <th className="py-2 px-3">السعر</th>
                      <th className="py-2 px-3">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEEEB]">
                    {receiptSale.items.map((it, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-3 font-semibold">{it.product_name}</td>
                        <td className="py-2 px-3 font-mono-num">{it.quantity}</td>
                        <td className="py-2 px-3 font-mono-num">{it.unit_price}</td>
                        <td className="py-2 px-3 font-mono-num font-bold">{it.line_total} ج.م</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="flex items-center justify-between pt-3 border-t border-[#C5A059] text-sm font-bold text-[#14452F]">
                  <span>الإجمالي المدفوع</span>
                  <span className="font-mono-num text-lg">{receiptSale.total_amount} ج.م</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
