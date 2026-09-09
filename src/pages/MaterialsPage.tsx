import { useState, useMemo } from 'react';
import { 
  Package, 
  AlertTriangle, 
  Plus, 
  ArrowUpRight, 
  ArrowDownRight, 
  IndianRupee, 
  Clock, 
  CheckCircle, 
  X,
  CreditCard
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { formatRupee } from '@/lib/utils';
import { 
  Material, 
  getMaterials, 
  setMaterials,
  getLowStockMaterials, 
  getProjects, 
  getMaterialTransactions, 
  addMaterialTransaction,
  updateMaterialTransactionStatus
} from '@/lib/storage';

const materialTypes = ['Cement', 'Steel', 'Stone', 'Bricks', 'Sand', 'Concrete Mix', 'Lumber', 'Custom'] as const;
const materialUnits = ['bags', 'tons', 'CFT', 'pallets', 'board feet', 'pieces', 'custom'] as const;

export default function MaterialsPage() {
  const { user } = useAuth();
  const [materials, setMaterialsState] = useState<Material[]>(getMaterials());
  const [transactions, setTransactions] = useState(getMaterialTransactions());
  const [projects] = useState(getProjects());
  const [activeTab, setActiveTab] = useState<'inventory' | 'transactions' | 'ledger'>('inventory');
  
  // Modals state
  const [isMaterialModalOpen, setIsMaterialModalOpen] = useState(false);
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [txType, setTxType] = useState<'Credit' | 'Debit'>('Credit');

  // Form states
  const [materialForm, setMaterialForm] = useState({
    name: '',
    customName: '',
    unit: 'bags',
    customUnit: '',
    minStock: '',
    siteId: projects[0]?.id || '',
  });

  const [txForm, setTxForm] = useState({
    materialId: '',
    projectId: '',
    quantity: '',
    supplierName: '',
    amount: '',
    date: new Date().toISOString().split('T')[0],
    status: 'Pending' as 'Paid' | 'Pending',
  });

  const userRole = user?.role || 'Client';

  const lowStockMaterials = useMemo(() => {
    return materials.filter(m => m.currentStock <= m.minStock);
  }, [materials]);

  // Aggregate pending amounts for ledger
  const pendingTransactions = useMemo(() => {
    return transactions.filter(t => t.type === 'Credit' && t.status === 'Pending');
  }, [transactions]);

  const totalPendingAmount = useMemo(() => {
    return pendingTransactions.reduce((sum, t) => sum + (t.amount || 0), 0);
  }, [pendingTransactions]);

  const handleCreateMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = materialForm.name === 'Custom' ? materialForm.customName : materialForm.name;
    const finalUnit = materialForm.unit === 'custom' ? materialForm.customUnit : materialForm.unit;
    
    if (!finalName || !finalUnit) {
      alert('Please fill in the material name and measurement unit.');
      return;
    }

    const minStockVal = parseFloat(materialForm.minStock);
    if (isNaN(minStockVal) || minStockVal < 0) return;

    const newMaterial: Material = {
      id: `mat-${Date.now()}`,
      name: finalName,
      unit: finalUnit,
      currentStock: 0, // starts empty, increased via Credit transaction
      minStock: minStockVal,
      siteId: materialForm.siteId,
    };

    const updated = [...getMaterials(), newMaterial];
    setMaterials(updated);
    setMaterialsState(updated);
    setIsMaterialModalOpen(false);
    
    // reset form
    setMaterialForm({
      name: '',
      customName: '',
      unit: 'bags',
      customUnit: '',
      minStock: '',
      siteId: projects[0]?.id || '',
    });
  };

  const handleLogTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    const qtyVal = parseFloat(txForm.quantity);
    if (isNaN(qtyVal) || qtyVal <= 0 || !txForm.materialId) return;

    const selectedMat = materials.find(m => m.id === txForm.materialId);
    if (!selectedMat) return;

    const amountVal = txForm.amount ? parseFloat(txForm.amount) : undefined;
    
    // Calculate Day of Week from Date
    const dateObj = new Date(txForm.date);
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayName = dayNames[dateObj.getDay()];

    const newTx = {
      id: `tx-${Date.now()}`,
      materialId: txForm.materialId,
      materialName: selectedMat.name,
      projectId: txForm.projectId || selectedMat.siteId,
      type: txType,
      quantity: qtyVal,
      unit: selectedMat.unit,
      supplierName: txType === 'Credit' ? txForm.supplierName : undefined,
      amount: txType === 'Credit' ? amountVal : undefined,
      date: txForm.date,
      dayOfWeek: dayName,
      status: txType === 'Credit' ? txForm.status : 'Paid',
    };

    addMaterialTransaction(newTx);
    
    // Refresh states
    setMaterialsState(getMaterials());
    setTransactions(getMaterialTransactions());
    setIsTxModalOpen(false);

    // Reset form
    setTxForm({
      materialId: '',
      projectId: '',
      quantity: '',
      supplierName: '',
      amount: '',
      date: new Date().toISOString().split('T')[0],
      status: 'Pending',
    });
  };

  const handleResolvePending = (txId: string) => {
    if (window.confirm('Mark this pending supplier payment as paid?')) {
      updateMaterialTransactionStatus(txId, 'Paid');
      setTransactions(getMaterialTransactions());
    }
  };

  const getStockPercentage = (current: number, min: number) => {
    if (min === 0) return 100;
    const max = min * 2;
    return Math.min((current / max) * 100, 100);
  };

  const getProjectName = (projId: string) => {
    return projects.find(p => p.id === projId)?.name || 'Unknown Location';
  };

  const formatCurrency = (value: number) => {
    return formatRupee(value);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Material Inventory & Supplier Ledgers</h1>
          <p className="text-muted-foreground">Track inventory stock, log credit/debit movements, and review amount pending</p>
        </div>
        {userRole !== 'Client' && (
          <div className="flex gap-2">
            {userRole !== 'Site Engineer' && (
              <button
                onClick={() => {
                  setTxType('Credit');
                  setIsTxModalOpen(true);
                }}
                className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 text-white rounded-xl font-medium hover:bg-emerald-700 transition-colors text-sm"
              >
                <ArrowUpRight className="w-4 h-4" />
                Log Credit (Purchase)
              </button>
            )}
            <button
              onClick={() => {
                setTxType('Debit');
                setIsTxModalOpen(true);
              }}
              className="flex items-center gap-2 px-4 py-2.5 bg-orange-600 text-white rounded-xl font-medium hover:bg-orange-700 transition-colors text-sm"
            >
              <ArrowDownRight className="w-4 h-4" />
              Log Debit (Usage)
            </button>
            {userRole === 'Admin' && (
              <button
                onClick={() => setIsMaterialModalOpen(true)}
                className="flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary/90 transition-colors text-sm"
              >
                <Plus className="w-4 h-4" />
                Add Item Type
              </button>
            )}
          </div>
        )}
      </div>

      {/* Warning Alert */}
      {lowStockMaterials.length > 0 && (
        <div className="alert-warning flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 alert-warning-icon flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-sm">Low Stock Alert</p>
            <p className="text-xs mt-0.5">
              The following material items are below minimum stock limits and need restock: {' '}
              <span className="font-bold">{lowStockMaterials.map(m => `${m.name} (${m.currentStock} ${m.unit})`).join(', ')}</span>
            </p>
          </div>
        </div>
      )}

      {/* Stats Cards */}
      <div className={`grid grid-cols-1 ${userRole === 'Site Engineer' ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-4`}>
        <div className="stats-card">
          <p className="text-sm text-muted-foreground">Unique Items Tracked</p>
          <p className="text-2xl font-bold text-foreground mt-1">{materials.length}</p>
        </div>
        <div className="stats-card">
          <p className="text-sm text-muted-foreground">Items in Low Stock</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{lowStockMaterials.length}</p>
        </div>
        {userRole !== 'Site Engineer' && (
          <div className="stats-card">
            <p className="text-sm text-muted-foreground">Total Supplier Balances Pending</p>
            <p className="text-2xl font-bold text-rose-600 mt-1">{formatCurrency(totalPendingAmount)}</p>
          </div>
        )}
      </div>

      {/* Sub Navigation Tabs */}
      <div className="flex border-b border-border">
        <button
          onClick={() => setActiveTab('inventory')}
          className={`px-5 py-3 border-b-2 font-medium text-sm transition-all ${
            activeTab === 'inventory' 
              ? 'border-primary text-primary' 
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          Material Stock levels
        </button>
        <button
          onClick={() => setActiveTab('transactions')}
          className={`px-5 py-3 border-b-2 font-medium text-sm transition-all ${
            activeTab === 'transactions' 
              ? 'border-primary text-primary' 
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          Transaction History
        </button>
        {userRole !== 'Site Engineer' && (
          <button
            onClick={() => setActiveTab('ledger')}
            className={`px-5 py-3 border-b-2 font-medium text-sm transition-all flex items-center gap-1.5 ${
              activeTab === 'ledger' 
                ? 'border-primary text-primary' 
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Clock className="w-4 h-4" />
            Supplier Pending Ledger
            {pendingTransactions.length > 0 && (
              <span className="ml-1 w-5 h-5 bg-rose-100 text-rose-700 text-xs font-bold flex items-center justify-center rounded-full">
                {pendingTransactions.length}
              </span>
            )}
          </button>
        )}
      </div>

      {/* Tab Panels */}
      {activeTab === 'inventory' && (
        <div className="stats-card overflow-hidden">
          <h3 className="font-semibold text-lg text-foreground mb-4">Stock Ledger by Construction Site</h3>
          <div className="overflow-x-auto -mx-6">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="pl-6">Material</th>
                  <th>Assigned Site</th>
                  <th>Unit</th>
                  <th>Current Stock</th>
                  <th>Min Stock Threshold</th>
                  <th>Availability Bar</th>
                  <th className="pr-6">Status</th>
                </tr>
              </thead>
              <tbody>
                {materials.map((material) => {
                  const isLow = material.currentStock <= material.minStock;
                  const stockPct = getStockPercentage(material.currentStock, material.minStock);
                  
                  return (
                    <tr key={material.id}>
                      <td className="pl-6 font-semibold text-foreground">{material.name}</td>
                      <td className="text-muted-foreground">{getProjectName(material.siteId)}</td>
                      <td className="text-muted-foreground capitalize">{material.unit}</td>
                      <td className={`font-bold ${isLow ? 'text-amber-600' : 'text-foreground'}`}>
                        {material.currentStock}
                      </td>
                      <td className="text-muted-foreground">{material.minStock}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
                            <div 
                              className={`h-full rounded-full ${isLow ? 'bg-amber-500' : 'bg-emerald-500'}`}
                              style={{ width: `${stockPct}%` }}
                            />
                          </div>
                          <span className="text-xs text-muted-foreground">{stockPct.toFixed(0)}%</span>
                        </div>
                      </td>
                      <td className="pr-6">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                          isLow ? 'bg-amber-100 text-amber-700 border border-amber-250' : 'bg-emerald-100 text-emerald-700 border border-emerald-250'
                        }`}>
                          {isLow ? 'Low Stock' : 'Adequate'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {materials.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center py-8 text-muted-foreground">
                      No material types created. Click Add Item Type to add cement, steel, etc.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'transactions' && (
        <div className="stats-card overflow-hidden">
          <h3 className="font-semibold text-lg text-foreground mb-4">Material Audit Log</h3>
          <div className="overflow-x-auto -mx-6">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="pl-6">Date</th>
                  <th>Day</th>
                  <th>Type</th>
                  <th>Material</th>
                  <th>Quantity</th>
                  <th>Project Site</th>
                  <th className={userRole === 'Site Engineer' ? "pr-6" : ""}>Supplier (Credit Only)</th>
                  {userRole !== 'Site Engineer' && (
                    <>
                      <th className="text-right">Transaction Cost</th>
                      <th className="pr-6 text-center">Status</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="pl-6 text-sm text-muted-foreground whitespace-nowrap">{tx.date}</td>
                    <td className="text-sm text-muted-foreground">{tx.dayOfWeek}</td>
                    <td>
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        tx.type === 'Credit' ? 'bg-emerald-100 text-emerald-800' : 'bg-orange-100 text-orange-800'
                      }`}>
                        {tx.type === 'Credit' ? 'Credit (In)' : 'Debit (Out)'}
                      </span>
                    </td>
                    <td className="font-semibold text-foreground">{tx.materialName}</td>
                    <td className="font-medium">{tx.quantity} {tx.unit}</td>
                    <td className="text-muted-foreground">{getProjectName(tx.projectId)}</td>
                    <td className={`text-muted-foreground ${userRole === 'Site Engineer' ? "pr-6" : ""}`}>{tx.supplierName || '-'}</td>
                    {userRole !== 'Site Engineer' && (
                      <>
                        <td className="text-right font-medium text-foreground">
                          {tx.amount ? formatCurrency(tx.amount) : '-'}
                        </td>
                        <td className="pr-6 text-center">
                          {tx.type === 'Credit' ? (
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${
                              tx.status === 'Paid' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-100 text-rose-700 border border-rose-200'
                            }`}>
                              {tx.status}
                            </span>
                          ) : '-'}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
                {transactions.length === 0 && (
                  <tr>
                    <td colSpan={userRole === 'Site Engineer' ? 7 : 9} className="text-center py-8 text-muted-foreground">
                      No stock movements logged. Use Credit or Debit buttons above to record entries.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'ledger' && (
        <div className="stats-card space-y-4">
          <div className="flex justify-between items-center border-b border-border pb-2 mb-4">
            <h3 className="font-semibold text-lg text-foreground">Outstanding Supplier Invoices</h3>
            <span className="text-xs text-muted-foreground">Lists all credit purchases marked as Pending.</span>
          </div>

          <div className="overflow-x-auto -mx-6">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="pl-6">Supplier</th>
                  <th>Material Item</th>
                  <th>Quantity Purchase</th>
                  <th>Transaction Day</th>
                  <th>Transaction Date</th>
                  <th>Total Pending Cost</th>
                  <th className="pr-6 text-right">Clear Balance</th>
                </tr>
              </thead>
              <tbody>
                {pendingTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-rose-50/20">
                    {/* supplierName, materialName, dayOfWeek, amount */}
                    <td className="pl-6 font-bold text-foreground">
                      <span className="bg-rose-50 text-rose-750 px-2 py-1 rounded-md border border-rose-200 font-bold text-rose-700">
                        {tx.supplierName}
                      </span>
                    </td>
                    <td className="font-semibold text-foreground">{tx.materialName}</td>
                    <td>{tx.quantity} {tx.unit}</td>
                    <td className="text-sm text-foreground font-semibold text-amber-700">{tx.dayOfWeek}</td>
                    <td className="text-xs text-muted-foreground">{tx.date}</td>
                    <td className="font-bold text-rose-600 text-lg">
                      {tx.amount ? formatCurrency(tx.amount) : '-'}
                    </td>
                    <td className="pr-6 text-right">
                      {userRole !== 'Client' ? (
                        <button
                          onClick={() => handleResolvePending(tx.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700 transition-colors"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          Mark Paid
                        </button>
                      ) : (
                        <span className="text-xs text-muted-foreground">Read Only</span>
                      )}
                    </td>
                  </tr>
                ))}
                {pendingTransactions.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center py-10 text-muted-foreground">
                      🎉 Excellent! No pending supplier amounts found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Material Modal */}
      {isMaterialModalOpen && (
        <div className="modal-overlay" onClick={() => setIsMaterialModalOpen(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-6 border-b border-border">
              <h2 className="text-lg font-semibold font-bold">Add Material Track Type</h2>
              <button onClick={() => setIsMaterialModalOpen(false)} className="p-2 rounded-lg hover:bg-muted">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateMaterial} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1.5">Material Name</label>
                <select
                  value={materialForm.name}
                  onChange={(e) => setMaterialForm({ ...materialForm, name: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
                  required
                >
                  <option value="">Select a common material...</option>
                  {materialTypes.map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              {materialForm.name === 'Custom' && (
                <div>
                  <label className="block text-sm font-medium mb-1.5">Specify Custom Material Name</label>
                  <input
                    type="text"
                    required
                    value={materialForm.customName}
                    onChange={(e) => setMaterialForm({ ...materialForm, customName: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
                    placeholder="e.g. Copper wiring, PVC pipe"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1.5">Measurement Unit</label>
                  <select
                    value={materialForm.unit}
                    onChange={(e) => setMaterialForm({ ...materialForm, unit: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
                  >
                    {materialUnits.map(unit => (
                      <option key={unit} value={unit}>{unit}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5">Min Stock Level Warning</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={materialForm.minStock}
                    onChange={(e) => setMaterialForm({ ...materialForm, minStock: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
                    placeholder="e.g. 50"
                  />
                </div>
              </div>

              {materialForm.unit === 'custom' && (
                <div>
                  <label className="block text-sm font-medium mb-1.5">Specify Measurement Unit</label>
                  <input
                    type="text"
                    required
                    value={materialForm.customUnit}
                    onChange={(e) => setMaterialForm({ ...materialForm, customUnit: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
                    placeholder="e.g. meters, rolls"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium mb-1.5">Assign to Site / Project</label>
                <select
                  value={materialForm.siteId}
                  onChange={(e) => setMaterialForm({ ...materialForm, siteId: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
                  required
                >
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setIsMaterialModalOpen(false)}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-border font-medium hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium hover:bg-primary/90"
                >
                  Create Material
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Credit / Debit transaction modal */}
      {isTxModalOpen && (
        <div className="modal-overlay" onClick={() => setIsTxModalOpen(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-6 border-b border-border">
              <h2 className="text-lg font-semibold">
                Log Material {txType === 'Credit' ? 'Credit (Purchase)' : 'Debit (Consumption)'}
              </h2>
              <button onClick={() => setIsTxModalOpen(false)} className="p-2 rounded-lg hover:bg-muted">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleLogTransaction} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1.5">Select Material</label>
                <select
                  required
                  value={txForm.materialId}
                  onChange={(e) => setTxForm({ ...txForm, materialId: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
                >
                  <option value="">Select an item...</option>
                  {materials.map(m => (
                    <option key={m.id} value={m.id}>{m.name} (Stock: {m.currentStock} {m.unit})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1.5">Quantity</label>
                  <input
                    type="number"
                    min="0.1"
                    step="any"
                    required
                    value={txForm.quantity}
                    onChange={(e) => setTxForm({ ...txForm, quantity: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
                    placeholder="Quantity"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1.5">Date</label>
                  <input
                    type="date"
                    required
                    value={txForm.date}
                    onChange={(e) => setTxForm({ ...txForm, date: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1.5">Assign to Project Site</label>
                <select
                  required
                  value={txForm.projectId}
                  onChange={(e) => setTxForm({ ...txForm, projectId: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
                >
                  <option value="">Select project site...</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              {txType === 'Credit' && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Supplier Name</label>
                      <input
                        type="text"
                        required
                        value={txForm.supplierName}
                        onChange={(e) => setTxForm({ ...txForm, supplierName: e.target.value })}
                        className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
                        placeholder="e.g. abc"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1.5">Total Bill Cost (₹)</label>
                      <input
                        type="number"
                        min="0"
                        required
                        value={txForm.amount}
                        onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })}
                        className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
                        placeholder="e.g. 20000"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1.5">Payment Status</label>
                    <select
                      value={txForm.status}
                      onChange={(e) => setTxForm({ ...txForm, status: e.target.value as any })}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background focus:outline-none"
                    >
                      <option value="Pending">Pending (Adds to Pending Ledger)</option>
                      <option value="Paid">Paid Immediately</option>
                    </select>
                  </div>
                </>
              )}

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setIsTxModalOpen(false)}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-border font-medium hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium hover:bg-primary/90"
                >
                  Record Transaction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
