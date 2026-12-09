import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Pencil,
  Plus,
  Search,
  Settings2,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { Customer } from '../core/types';

// ============================================================================
// 1. ManageableSelect (Products, Suppliers, Return Reasons, Units)
// ============================================================================

interface ManageableSelectProps {
  id?: string;
  items: string[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  addPlaceholder?: string;
  manageTitle?: string;
  dir?: 'rtl' | 'ltr';
  onAdd: (name: string) => { ok: boolean; error?: string; value?: string };
  onRename?: (
    oldName: string,
    newName: string,
  ) => { ok: boolean; error?: string; value?: string };
  onDelete?: (name: string) => { ok: boolean; error?: string };
  className?: string;
}

export const ManageableSelect: React.FC<ManageableSelectProps> = ({
  id,
  items,
  value,
  onChange,
  placeholder = 'انتخاب کنید...',
  addPlaceholder = 'عنوان مورد جدید...',
  manageTitle = 'مدیریت لیست',
  dir = 'rtl',
  onAdd,
  onRename,
  onDelete,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [showInlineAdd, setShowInlineAdd] = useState(false);
  const [newItemText, setNewItemText] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);

  // Manage modal state
  const [manageOpen, setManageOpen] = useState(false);
  const [manageSearch, setManageSearch] = useState('');
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [manageAddText, setManageAddText] = useState('');
  const [manageError, setManageError] = useState<string | null>(null);
  const [manageSuccess, setManageSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.toLowerCase().includes(q));
  }, [items, query]);

  const manageFilteredItems = useMemo(() => {
    const q = manageSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.toLowerCase().includes(q));
  }, [items, manageSearch]);

  const handleQuickAdd = (textToAdd?: string) => {
    setInlineError(null);
    const candidate = (textToAdd ?? newItemText).trim();
    if (!candidate) {
      setInlineError('لطفاً عنوان مورد جدید را وارد کنید.');
      return;
    }
    const res = onAdd(candidate);
    if (!res.ok) {
      setInlineError(res.error ?? 'خطا در افزودن مورد.');
      return;
    }
    onChange(res.value ?? candidate);
    setNewItemText('');
    setShowInlineAdd(false);
    setQuery('');
    setOpen(false);
  };

  const handleManageAdd = () => {
    setManageError(null);
    setManageSuccess(null);
    const candidate = manageAddText.trim();
    if (!candidate) {
      setManageError('عنوان مورد جدید را وارد کنید.');
      return;
    }
    const res = onAdd(candidate);
    if (!res.ok) {
      setManageError(res.error ?? 'خطا در افزودن.');
      return;
    }
    onChange(res.value ?? candidate);
    setManageAddText('');
    setManageSuccess(`«${res.value ?? candidate}» به لیست اضافه شد.`);
  };

  const handleSaveRename = (oldName: string) => {
    if (!onRename) return;
    setManageError(null);
    setManageSuccess(null);
    const res = onRename(oldName, editDraft);
    if (!res.ok) {
      setManageError(res.error ?? 'خطا در ویرایش.');
      return;
    }
    if (value === oldName) {
      onChange(res.value ?? editDraft.trim());
    }
    setEditingItem(null);
    setEditDraft('');
    setManageSuccess(`تغییر نام به «${res.value ?? editDraft.trim()}» انجام شد.`);
  };

  const handleDeleteItem = (item: string) => {
    if (!onDelete) return;
    setManageError(null);
    setManageSuccess(null);
    const res = onDelete(item);
    if (!res.ok) {
      setManageError(res.error ?? 'امکان حذف این مورد وجود ندارد.');
      return;
    }
    if (value === item) {
      onChange('');
    }
    setManageSuccess(`«${item}» با موفقیت حذف شد.`);
  };

  const exactMatchExists = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return items.some((it) => it.toLowerCase() === q);
  }, [items, query]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="flex items-stretch gap-1.5">
        <button
          id={id}
          type="button"
          onClick={() => {
            setOpen((prev) => !prev);
            setInlineError(null);
          }}
          className="flex-1 flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 hover:border-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 outline-none transition text-right min-h-[38px]"
        >
          <span
            dir={dir}
            className={`truncate ${value ? 'font-medium text-slate-900' : 'text-slate-400'}`}
          >
            {value || placeholder}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>

        {(onRename || onDelete) && (
          <button
            type="button"
            onClick={() => {
              setManageOpen(true);
              setManageError(null);
              setManageSuccess(null);
              setEditingItem(null);
              setOpen(false);
            }}
            title={`مدیریت لیست (${manageTitle})`}
            className="px-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 hover:text-[#1D4ED8] text-slate-600 transition flex items-center justify-center shrink-0"
          >
            <Settings2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Dropdown Popover */}
      {open && (
        <div
          dir="rtl"
          className="absolute right-0 left-0 mt-1.5 z-40 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden min-w-[240px]"
        >
          {/* Search box */}
          <div className="p-2 border-b border-slate-100 bg-slate-50/70">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جستجو..."
                className="w-full pr-8 pl-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:border-blue-600 outline-none"
              />
            </div>
          </div>

          {/* Options list */}
          <div className="max-h-52 overflow-y-auto divide-y divide-slate-50">
            {filteredItems.map((item) => {
              const selected = item === value;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    onChange(item);
                    setQuery('');
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2 text-xs flex items-center justify-between gap-2 transition text-right ${
                    selected
                      ? 'bg-blue-50 text-[#1D4ED8] font-bold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span dir={dir} className="truncate">
                    {item}
                  </span>
                  {selected && <Check className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />}
                </button>
              );
            })}

            {filteredItems.length === 0 && (
              <div className="px-3 py-4 text-center text-xs text-slate-400">
                موردی یافت نشد.
              </div>
            )}
          </div>

          {/* Inline quick add when searching a non-existing item */}
          {query.trim() && !exactMatchExists && (
            <div className="p-2 border-t border-slate-100 bg-blue-50/60">
              <button
                type="button"
                onClick={() => handleQuickAdd(query.trim())}
                className="w-full py-1.5 px-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>افزودن «{query.trim()}»</span>
              </button>
            </div>
          )}

          {/* Footer actions: + Add New & Manage List */}
          <div className="p-2 border-t border-slate-200 bg-slate-50 space-y-2">
            {showInlineAdd ? (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newItemText}
                    onChange={(e) => setNewItemText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleQuickAdd();
                      }
                    }}
                    placeholder={addPlaceholder}
                    className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:border-blue-600 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleQuickAdd()}
                    className="px-2.5 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold"
                  >
                    ثبت
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowInlineAdd(false);
                      setInlineError(null);
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {inlineError && (
                  <p className="text-[11px] text-rose-600 font-medium">{inlineError}</p>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowInlineAdd(true);
                    setInlineError(null);
                  }}
                  className="text-xs font-bold text-[#1D4ED8] hover:text-[#1E40AF] flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>افزودن مورد جدید</span>
                </button>

                {(onRename || onDelete) && (
                  <button
                    type="button"
                    onClick={() => {
                      setManageOpen(true);
                      setManageError(null);
                      setManageSuccess(null);
                      setEditingItem(null);
                      setOpen(false);
                    }}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    <span>مدیریت لیست</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Manage List Modal (Add / Edit / Safe Delete) */}
      {manageOpen && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{manageTitle}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  افزودن، ویرایش یا حذف موارد ({items.length} مورد)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManageOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 space-y-2.5">
              {/* Add new bar */}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={manageAddText}
                  onChange={(e) => setManageAddText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleManageAdd();
                    }
                  }}
                  placeholder={addPlaceholder}
                  className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:border-blue-600 outline-none"
                />
                <button
                  type="button"
                  onClick={handleManageAdd}
                  className="px-3.5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>افزودن</span>
                </button>
              </div>

              {/* Search filter */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5" />
                <input
                  type="text"
                  value={manageSearch}
                  onChange={(e) => setManageSearch(e.target.value)}
                  placeholder="جستجو در لیست..."
                  className="w-full pr-8 pl-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:border-blue-600 outline-none"
                />
              </div>

              {manageError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {manageError}
                </div>
              )}
              {manageSuccess && (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
                  {manageSuccess}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 px-4 py-1">
              {manageFilteredItems.map((item) => {
                const isEditing = editingItem === item;
                return (
                  <div
                    key={item}
                    className="py-2.5 flex items-center justify-between gap-2"
                  >
                    {isEditing ? (
                      <div className="flex-1 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveRename(item);
                            }
                          }}
                          className="flex-1 px-2.5 py-1 text-xs border border-blue-400 rounded-lg focus:border-blue-600 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveRename(item)}
                          className="px-2.5 py-1 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold"
                        >
                          ذخیره
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem(null);
                            setEditDraft('');
                          }}
                          className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs"
                        >
                          لغو
                        </button>
                      </div>
                    ) : (
                      <>
                        <span
                          dir={dir}
                          className="text-xs font-semibold text-slate-800 truncate"
                        >
                          {item}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {onRename && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingItem(item);
                                setEditDraft(item);
                                setManageError(null);
                              }}
                              title="ویرایش نام"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 transition"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item)}
                              title="حذف"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}

              {manageFilteredItems.length === 0 && (
                <div className="py-8 text-center text-xs text-slate-400">
                  موردی یافت نشد.
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setManageOpen(false)}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold transition"
              >
                بستن
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 2. CustomerManageableSelect (Customer Name + ShortCode + Phone + Address)
// ============================================================================

interface CustomerManageableSelectProps {
  customers: Customer[];
  selectedCustomerId: string;
  onSelect: (customer: Customer | null) => void;
  onAdd: (params: {
    name: string;
    shortCode: string;
    phone: string;
    address: string;
  }) => { ok: boolean; error?: string; customer?: Customer };
  onUpdate: (params: {
    id: string;
    name: string;
    shortCode: string;
    phone: string;
    address: string;
  }) => { ok: boolean; error?: string; customer?: Customer };
  onDelete: (customerId: string) => { ok: boolean; error?: string };
  placeholder?: string;
}

export const CustomerManageableSelect: React.FC<CustomerManageableSelectProps> = ({
  customers,
  selectedCustomerId,
  onSelect,
  onAdd,
  onUpdate,
  onDelete,
  placeholder = 'جستجو و انتخاب خریدار / کلینیک / پزشک...',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  // Add / Edit / Manage modal
  const [modalMode, setModalMode] = useState<'NONE' | 'ADD' | 'MANAGE'>('NONE');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formShortCode, setFormShortCode] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalSuccess, setModalSuccess] = useState<string | null>(null);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId],
  );

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.shortCode.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        c.address.toLowerCase().includes(q),
    );
  }, [customers, query]);

  const openAddModal = () => {
    setFormName('');
    setFormShortCode('');
    setFormPhone('');
    setFormAddress('');
    setEditingId(null);
    setModalError(null);
    setModalSuccess(null);
    setModalMode('ADD');
    setOpen(false);
  };

  const openManageModal = () => {
    setEditingId(null);
    setModalError(null);
    setModalSuccess(null);
    setModalMode('MANAGE');
    setOpen(false);
  };

  const handleSaveCustomer = (e?: React.SyntheticEvent) => {
    e?.preventDefault();
    setModalError(null);
    setModalSuccess(null);
    if (editingId) {
      const res = onUpdate({
        id: editingId,
        name: formName,
        shortCode: formShortCode,
        phone: formPhone,
        address: formAddress,
      });
      if (!res.ok) {
        setModalError(res.error ?? 'خطا در ویرایش خریدار.');
        return;
      }
      if (res.customer && selectedCustomerId === editingId) {
        onSelect(res.customer);
      }
      setEditingId(null);
      setModalSuccess('مشخصات خریدار با موفقیت ویرایش شد.');
      return;
    }

    const res = onAdd({
      name: formName,
      shortCode: formShortCode,
      phone: formPhone,
      address: formAddress,
    });
    if (!res.ok) {
      setModalError(res.error ?? 'خطا در ثبت خریدار جدید.');
      return;
    }
    if (res.customer) {
      onSelect(res.customer);
    }
    setModalMode('NONE');
  };

  const handleDeleteCustomer = (cust: Customer) => {
    setModalError(null);
    setModalSuccess(null);
    const res = onDelete(cust.id);
    if (!res.ok) {
      setModalError(res.error ?? 'امکان حذف این خریدار وجود ندارد.');
      return;
    }
    if (selectedCustomerId === cust.id) {
      onSelect(null);
    }
    setModalSuccess(`خریدار «${cust.name}» حذف شد.`);
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-stretch gap-1.5">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex-1 flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 hover:border-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 outline-none transition text-right min-h-[38px]"
        >
          <span className={`truncate ${selectedCustomer ? 'font-semibold' : 'text-slate-400'}`}>
            {selectedCustomer
              ? `${selectedCustomer.name} (${selectedCustomer.shortCode})`
              : placeholder}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>

        <button
          type="button"
          onClick={openAddModal}
          className="px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold flex items-center gap-1.5 transition shrink-0"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">افزودن خریدار جدید</span>
        </button>

        <button
          type="button"
          onClick={openManageModal}
          title="مدیریت لیست خریداران (ویرایش / حذف)"
          className="px-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 hover:text-[#1D4ED8] text-slate-600 transition flex items-center justify-center shrink-0"
        >
          <Settings2 className="w-4 h-4" />
        </button>
      </div>

      {open && (
        <div
          dir="rtl"
          className="absolute right-0 left-0 mt-1.5 z-40 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
        >
          <div className="p-2 border-b border-slate-100 bg-slate-50/70">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جستجو بر اساس نام، کد اختصاری یا تلفن..."
                className="w-full pr-8 pl-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:border-blue-600 outline-none"
              />
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto divide-y divide-slate-50">
            {filtered.map((cust) => {
              const isSelected = cust.id === selectedCustomerId;
              return (
                <button
                  key={cust.id}
                  type="button"
                  onClick={() => {
                    onSelect(cust);
                    setQuery('');
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2.5 text-right flex items-center justify-between gap-2 transition ${
                    isSelected ? 'bg-blue-50 text-[#1D4ED8]' : 'hover:bg-slate-50 text-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold truncate">{cust.name}</span>
                      <span
                        dir="ltr"
                        className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700"
                      >
                        {cust.shortCode}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {cust.phone} — {cust.address}
                    </div>
                  </div>
                  {isSelected && <Check className="w-4 h-4 text-[#1D4ED8] shrink-0" />}
                </button>
              );
            })}

            {filtered.length === 0 && (
              <div className="px-3 py-5 text-center text-xs text-slate-400">
                خریداری یافت نشد. از دکمه «افزودن خریدار جدید» استفاده کنید.
              </div>
            )}
          </div>

          <div className="p-2 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
            <button
              type="button"
              onClick={openAddModal}
              className="text-xs font-bold text-[#1D4ED8] hover:text-[#1E40AF] flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>افزودن خریدار جدید</span>
            </button>
            <button
              type="button"
              onClick={openManageModal}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>مدیریت لیست</span>
            </button>
          </div>
        </div>
      )}

      {/* Add Customer Modal */}
      {modalMode === 'ADD' && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">افزودن خریدار جدید</h3>
              <button
                type="button"
                onClick={() => setModalMode('NONE')}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  نام خریدار / کلینیک / پزشک *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="مثلاً کلینیک زیبایی آرا"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-blue-600 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  نام / کد اختصاری خریدار (لاتین) *
                </label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  maxLength={5}
                  value={formShortCode}
                  onChange={(e) =>
                    setFormShortCode(
                      e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5),
                    )
                  }
                  placeholder="مثلاً AR یا MK"
                  className="w-full px-3 py-2 text-sm font-mono uppercase text-left border border-slate-300 rounded-lg focus:border-blue-600 outline-none"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  این کد به‌عنوان پیشوند شماره فاکتورهای این خریدار ثبت می‌شود (مثلاً AR-1405-0001).
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  شماره تلفن *
                </label>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  placeholder="09123456789"
                  className="w-full px-3 py-2 text-sm font-mono text-left border border-slate-300 rounded-lg focus:border-blue-600 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">آدرس *</label>
                <textarea
                  rows={2}
                  required
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  placeholder="نشانی دقیق محل تحویل..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:border-blue-600 outline-none resize-none"
                />
              </div>

              {modalError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {modalError}
                </div>
              )}
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalMode('NONE')}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => handleSaveCustomer()}
                className="px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold"
              >
                ذخیره خریدار
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manage Customers Modal */}
      {modalMode === 'MANAGE' && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-sm font-bold text-slate-900">مدیریت لیست خریداران</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  ویرایش مشخصات یا حذف خریداران بدون فاکتور ({customers.length} خریدار)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalMode('NONE')}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto flex-1">
              {modalError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {modalError}
                </div>
              )}
              {modalSuccess && (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
                  {modalSuccess}
                </div>
              )}

              {editingId && (
                <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/40 space-y-3">
                  <div className="text-xs font-bold text-[#1D4ED8]">ویرایش مشخصات خریدار</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      placeholder="نام خریدار"
                      className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      required
                      maxLength={5}
                      value={formShortCode}
                      onChange={(e) =>
                        setFormShortCode(
                          e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5),
                        )
                      }
                      placeholder="کد اختصاری (لاتین)"
                      className="px-3 py-2 text-xs font-mono uppercase text-left bg-white border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      required
                      value={formPhone}
                      onChange={(e) => setFormPhone(e.target.value)}
                      placeholder="تلفن"
                      className="px-3 py-2 text-xs font-mono text-left bg-white border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      required
                      value={formAddress}
                      onChange={(e) => setFormAddress(e.target.value)}
                      placeholder="آدرس"
                      className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-600"
                    >
                      انصراف
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveCustomer()}
                      className="px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold"
                    >
                      ذخیره تغییرات
                    </button>
                  </div>
                </div>
              )}

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {customers.map((cust) => (
                  <div
                    key={cust.id}
                    className="px-3.5 py-3 flex items-center justify-between gap-3 bg-white hover:bg-slate-50/70"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">{cust.name}</span>
                        <span
                          dir="ltr"
                          className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-blue-50 text-[#1D4ED8]"
                        >
                          {cust.shortCode}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {cust.phone} — {cust.address}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(cust.id);
                          setFormName(cust.name);
                          setFormShortCode(cust.shortCode);
                          setFormPhone(cust.phone);
                          setFormAddress(cust.address);
                          setModalError(null);
                        }}
                        title="ویرایش"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 transition"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomer(cust)}
                        title="حذف"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                {customers.length === 0 && (
                  <div className="py-8 text-center text-xs text-slate-400">
                    هنوز خریداری ثبت نشده است.
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <button
                type="button"
                onClick={openAddModal}
                className="px-3.5 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>افزودن خریدار جدید</span>
              </button>
              <button
                type="button"
                onClick={() => setModalMode('NONE')}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold"
              >
                بستن
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
