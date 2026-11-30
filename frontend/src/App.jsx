import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import Layout from './components/Layout'
import Login from './pages/Login'

// Each page is its own file in the build, downloaded the first time it is opened.
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Companies = lazy(() => import('./pages/Companies'))
const Employees = lazy(() => import('./pages/Employees'))
const Customers = lazy(() => import('./pages/Customers'))
const Products = lazy(() => import('./pages/Products'))
const SalesOrders = lazy(() => import('./pages/SalesOrders'))
const Shipments = lazy(() => import('./pages/Shipments'))
const Reports = lazy(() => import('./pages/Reports'))
const Invoices = lazy(() => import('./pages/Invoices'))
const Payments = lazy(() => import('./pages/Payments'))
const Stock = lazy(() => import('./pages/Stock'))
const StockMovements = lazy(() => import('./pages/StockMovements'))
const Warehouses = lazy(() => import('./pages/Warehouses'))
const BuyerEnquiries = lazy(() => import('./pages/BuyerEnquiries'))
const Buyers = lazy(() => import('./pages/Buyers'))
const BuyerPipeline = lazy(() => import('./pages/BuyerPipeline'))
const BuyerDetail = lazy(() => import('./pages/BuyerDetail'))
const CostSheets = lazy(() => import('./pages/CostSheets'))
const CostSheetDetail = lazy(() => import('./pages/CostSheetDetail'))
const Quotations = lazy(() => import('./pages/Quotations'))
const QuotationDetail = lazy(() => import('./pages/QuotationDetail'))
const Orders = lazy(() => import('./pages/Orders'))
const OrderDetail = lazy(() => import('./pages/OrderDetail'))
const TechPacks = lazy(() => import('./pages/TechPacks'))
const TechPackDetail = lazy(() => import('./pages/TechPackDetail'))
const Samples = lazy(() => import('./pages/Samples'))
const SampleDetail = lazy(() => import('./pages/SampleDetail'))
const Suppliers = lazy(() => import('./pages/Suppliers'))
const MaterialRequirements = lazy(() => import('./pages/MaterialRequirements'))
const MaterialRequirementDetail = lazy(() => import('./pages/MaterialRequirementDetail'))
const RFQs = lazy(() => import('./pages/RFQs'))
const RFQDetail = lazy(() => import('./pages/RFQDetail'))
const PurchaseOrders = lazy(() => import('./pages/PurchaseOrders'))
const PurchaseOrderDetail = lazy(() => import('./pages/PurchaseOrderDetail'))
const GoodsReceipts = lazy(() => import('./pages/GoodsReceipts'))
const GoodsReceiptDetail = lazy(() => import('./pages/GoodsReceiptDetail'))
const MaterialStock = lazy(() => import('./pages/MaterialStock'))
const Allocation = lazy(() => import('./pages/Allocation'))
const ProductionPlan = lazy(() => import('./pages/ProductionPlan'))
const ProductionOrderDetail = lazy(() => import('./pages/ProductionOrderDetail'))
const DailyOutput = lazy(() => import('./pages/DailyOutput'))
const ProductionLines = lazy(() => import('./pages/ProductionLines'))
const DefectControl = lazy(() => import('./pages/DefectControl'))
const InlineQC = lazy(() => import('./pages/InlineQC'))
const FinalInspections = lazy(() => import('./pages/FinalInspections'))
const DefectTypes = lazy(() => import('./pages/DefectTypes'))
const PackingLists = lazy(() => import('./pages/PackingLists'))
const ExportShipments = lazy(() => import('./pages/ExportShipments'))
const ExportInvoices = lazy(() => import('./pages/ExportInvoices'))
const Receivables = lazy(() => import('./pages/Receivables'))
const OrderProfit = lazy(() => import('./pages/OrderProfit'))

function RequireAuth({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="center muted">Loading…</div>
  return user ? children : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<RequireAuth><Layout /></RequireAuth>}>
        <Route index element={<Dashboard />} />
        <Route path="buyer-enquiries" element={<BuyerEnquiries />} />
        <Route path="buyers" element={<Buyers />} />
        <Route path="buyers/pipeline" element={<BuyerPipeline />} />
        <Route path="buyers/:id" element={<BuyerDetail />} />
        <Route path="costing" element={<CostSheets />} />
        <Route path="costing/:id" element={<CostSheetDetail />} />
        <Route path="quotations" element={<Quotations />} />
        <Route path="quotations/new" element={<QuotationDetail key="new" />} />
        <Route path="quotations/:id" element={<QuotationDetail />} />
        <Route path="orders" element={<Orders />} />
        <Route path="orders/:id" element={<OrderDetail />} />
        <Route path="tech-packs" element={<TechPacks />} />
        <Route path="tech-packs/:id" element={<TechPackDetail />} />
        <Route path="samples" element={<Samples />} />
        <Route path="samples/:id" element={<SampleDetail />} />
        <Route path="suppliers" element={<Suppliers />} />
        <Route path="requirements" element={<MaterialRequirements />} />
        <Route path="requirements/:id" element={<MaterialRequirementDetail />} />
        <Route path="rfqs" element={<RFQs />} />
        <Route path="rfqs/new" element={<RFQDetail key="new" />} />
        <Route path="rfqs/:id" element={<RFQDetail />} />
        <Route path="purchase-orders" element={<PurchaseOrders />} />
        <Route path="purchase-orders/new" element={<PurchaseOrderDetail key="new" />} />
        <Route path="purchase-orders/:id" element={<PurchaseOrderDetail />} />
        <Route path="receipts" element={<GoodsReceipts />} />
        <Route path="receipts/new" element={<GoodsReceiptDetail key="new" />} />
        <Route path="receipts/:id" element={<GoodsReceiptDetail />} />
        <Route path="material-stock" element={<MaterialStock />} />
        <Route path="allocation" element={<Allocation />} />
        <Route path="allocation/:id" element={<Allocation />} />
        <Route path="production" element={<ProductionPlan />} />
        <Route path="production/new" element={<ProductionOrderDetail key="new" />} />
        <Route path="production/daily" element={<DailyOutput />} />
        <Route path="production/lines" element={<ProductionLines />} />
        <Route path="production/:id" element={<ProductionOrderDetail />} />
        <Route path="quality" element={<DefectControl />} />
        <Route path="quality/inline" element={<InlineQC />} />
        <Route path="quality/final" element={<FinalInspections />} />
        <Route path="quality/final/:id" element={<FinalInspections key="fi" />} />
        <Route path="quality/defects" element={<DefectTypes />} />
        <Route path="packing" element={<PackingLists />} />
        <Route path="packing/:id" element={<PackingLists key="pl" />} />
        <Route path="shipments" element={<ExportShipments />} />
        <Route path="shipments/:id" element={<ExportShipments key="sh" />} />
        <Route path="finance/invoices" element={<ExportInvoices />} />
        <Route path="finance/invoices/:id" element={<ExportInvoices key="inv" />} />
        <Route path="finance/receivables" element={<Receivables />} />
        <Route path="finance/profit" element={<OrderProfit />} />
        <Route path="finance/profit/:id" element={<OrderProfit key="op" />} />
        <Route path="companies" element={<Companies />} />
        <Route path="employees" element={<Employees />} />
        <Route path="customers" element={<Customers />} />
        <Route path="products" element={<Products />} />
        <Route path="sales" element={<SalesOrders />} />
        <Route path="invoices" element={<Invoices />} />
        <Route path="payments" element={<Payments />} />
        <Route path="stock" element={<Stock />} />
        <Route path="stock-movements" element={<StockMovements />} />
        <Route path="warehouses" element={<Warehouses />} />
        <Route path="ddp" element={<Shipments />} />
        <Route path="reports" element={<Reports />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
