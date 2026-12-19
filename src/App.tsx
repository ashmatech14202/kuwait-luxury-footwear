import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CartProvider } from "@/context/CartContext";
import { AdminAuthProvider } from "@/hooks/useAdminAuth";
import { LanguageProvider } from "@/context/LanguageContext";
import WhatsAppButton from "@/components/WhatsAppButton";
import FacebookPixelProvider from "@/components/FacebookPixelProvider";
import ProtectedAdminRoute from "@/components/ProtectedAdminRoute";
import VisitorTracker from "@/components/VisitorTracker";
import ScrollToTop from "@/components/ScrollToTop";
import LiveChatWidget from "@/components/LiveChatWidget";
import MobileBottomNav from "@/components/MobileBottomNav";
import Index from "./pages/Index.tsx";
import ShopPage from "./pages/ShopPage.tsx";
import ProductPage from "./pages/ProductPage.tsx";
import CartPage from "./pages/CartPage.tsx";
import CheckoutPage from "./pages/CheckoutPage.tsx";
import WishlistPage from "./pages/WishlistPage.tsx";
import AdminLayout from "./pages/admin/AdminLayout.tsx";
import DatabaseExportPage from "./pages/admin/DatabaseExportPage.tsx";
import AdminLoginPage from "./pages/admin/AdminLoginPage.tsx";
import Dashboard from "./pages/admin/Dashboard.tsx";
import ProductsManager from "./pages/admin/ProductsManager.tsx";
import SizeCheckPage from "./pages/admin/SizeCheckPage.tsx";
import OrdersManager from "./pages/admin/OrdersManager.tsx";
import OrderDetailsPage from "./pages/admin/OrderDetailsPage.tsx";
import CouponsManager from "./pages/admin/CouponsManager.tsx";
import CheckoutLeadsManager from "./pages/admin/CheckoutLeadsManager.tsx";
import CategoriesManager from "./pages/admin/CategoriesManager.tsx";
import ProductTypesManager from "./pages/admin/ProductTypesManager.tsx";
import BannersManager from "./pages/admin/BannersManager.tsx";
import AnalyticsPage from "./pages/admin/AnalyticsPage.tsx";
import VisitorAnalyticsPage from "./pages/admin/VisitorAnalyticsPage.tsx";
import BestSellersPage from "./pages/admin/BestSellersPage.tsx";
import ShippingMethodsManager from "./pages/admin/ShippingMethodsManager.tsx";
import PaymentMethodsManager from "./pages/admin/PaymentMethodsManager.tsx";
import ReviewsManager from "./pages/admin/ReviewsManager.tsx";
import CustomersPage from "./pages/admin/CustomersPage.tsx";
import SettingsPage from "./pages/admin/SettingsPage.tsx";
import MarketingTrackingPage from "./pages/admin/MarketingTrackingPage.tsx";
import PagesManager from "./pages/admin/PagesManager.tsx";
import ReplyMakerPage from "./pages/admin/ReplyMakerPage.tsx";
import TeamManager from "./pages/admin/TeamManager.tsx";
import EmployeesManager from "./pages/admin/EmployeesManager.tsx";
import ActivityLogsPage from "./pages/admin/ActivityLogsPage.tsx";
import BulkWhatsAppPage from "./pages/admin/BulkWhatsAppPage.tsx";
import WhatsAppChatPage from "./pages/admin/WhatsAppChatPage.tsx";
import WhatsAppTemplatesPage from "./pages/admin/WhatsAppTemplatesPage.tsx";
import WhatsAppLeadsPage from "./pages/admin/WhatsAppLeadsPage.tsx";
import CustomerLookupPage from "./pages/admin/CustomerLookupPage.tsx";
import ImportedCustomersPage from "./pages/admin/ImportedCustomersPage.tsx";
import ProductFeedPage from "./pages/admin/ProductFeedPage.tsx";
import ProductViewsPage from "./pages/admin/ProductViewsPage.tsx";
import AboutPage from "./pages/AboutPage.tsx";
import ContactPage from "./pages/ContactPage.tsx";
import NotFound from "./pages/NotFound.tsx";
import PushNotificationsPage from "./pages/admin/PushNotificationsPage.tsx";
import MarketingCostPage from "./pages/admin/MarketingCostPage.tsx";
import SuppliersPage from "./pages/admin/SuppliersPage.tsx";
import WhatsAppMarketingReportPage from "./pages/admin/WhatsAppMarketingReportPage.tsx";
import SupplierOrderAIPage from "./pages/admin/SupplierOrderAIPage.tsx";
import SiteLockPage from "./pages/admin/SiteLockPage.tsx";
import AdsPage from "./pages/admin/AdsPage.tsx";
import BIOverviewPage from "./pages/admin/bi/BIOverviewPage.tsx";
import BIProductsPage from "./pages/admin/bi/BIProductsPage.tsx";
import BICustomersPage from "./pages/admin/bi/BICustomersPage.tsx";
import BIReturnsPage from "./pages/admin/bi/BIReturnsPage.tsx";
import BIRecommendationsPage from "./pages/admin/bi/BIRecommendationsPage.tsx";
import BIInventoryPage from "./pages/admin/bi/BIInventoryPage.tsx";
import BISettingsPage from "./pages/admin/bi/BISettingsPage.tsx";
import PushPrompt from "./components/PushPrompt.tsx";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <CartProvider>
        <AdminAuthProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <LanguageProvider>
            <ScrollToTop />
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/shop" element={<ShopPage />} />
              <Route path="/product/:id" element={<ProductPage />} />
              <Route path="/cart" element={<CartPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/wishlist" element={<WishlistPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route path="/admin" element={
                <ProtectedAdminRoute>
                  <AdminLayout />
                </ProtectedAdminRoute>
              }>
                <Route index element={<ProtectedAdminRoute permission="dashboard"><Dashboard /></ProtectedAdminRoute>} />
                <Route path="products" element={<ProtectedAdminRoute permission="products"><ProductsManager /></ProtectedAdminRoute>} />
                <Route path="size-check" element={<ProtectedAdminRoute permission="products"><SizeCheckPage /></ProtectedAdminRoute>} />
                <Route path="orders" element={<ProtectedAdminRoute permission="orders"><OrdersManager /></ProtectedAdminRoute>} />
                <Route path="orders/:id" element={<ProtectedAdminRoute permission="orders"><OrderDetailsPage /></ProtectedAdminRoute>} />
                <Route path="categories" element={<ProtectedAdminRoute permission="categories"><CategoriesManager /></ProtectedAdminRoute>} />
                <Route path="item-types" element={<ProtectedAdminRoute permission="product_types"><ProductTypesManager /></ProtectedAdminRoute>} />
                <Route path="coupons" element={<ProtectedAdminRoute permission="coupons"><CouponsManager /></ProtectedAdminRoute>} />
                <Route path="checkout-leads" element={<ProtectedAdminRoute permission="leads"><CheckoutLeadsManager /></ProtectedAdminRoute>} />
                <Route path="banners" element={<ProtectedAdminRoute permission="banners"><BannersManager /></ProtectedAdminRoute>} />
                <Route path="analytics" element={<ProtectedAdminRoute permission="analytics"><AnalyticsPage /></ProtectedAdminRoute>} />
                <Route path="visitor-analytics" element={<ProtectedAdminRoute permission="visitor_analytics"><VisitorAnalyticsPage /></ProtectedAdminRoute>} />
                <Route path="best-sellers" element={<ProtectedAdminRoute permission="best_sellers"><BestSellersPage /></ProtectedAdminRoute>} />
                <Route path="customers" element={<ProtectedAdminRoute permission="customers"><CustomersPage /></ProtectedAdminRoute>} />
                <Route path="imported-customers" element={<ProtectedAdminRoute permission="imported_customers"><ImportedCustomersPage /></ProtectedAdminRoute>} />
                <Route path="settings" element={<ProtectedAdminRoute permission="settings"><SettingsPage /></ProtectedAdminRoute>} />
                <Route path="marketing" element={<ProtectedAdminRoute permission="marketing"><MarketingTrackingPage /></ProtectedAdminRoute>} />
                <Route path="shipping" element={<ProtectedAdminRoute permission="shipping"><ShippingMethodsManager /></ProtectedAdminRoute>} />
                <Route path="payments" element={<ProtectedAdminRoute permission="payments"><PaymentMethodsManager /></ProtectedAdminRoute>} />
                <Route path="reviews" element={<ProtectedAdminRoute permission="reviews"><ReviewsManager /></ProtectedAdminRoute>} />
                <Route path="pages" element={<ProtectedAdminRoute permission="pages"><PagesManager /></ProtectedAdminRoute>} />
                <Route path="reply-maker" element={<ProtectedAdminRoute permission="reply_maker"><ReplyMakerPage /></ProtectedAdminRoute>} />
                <Route path="team" element={<ProtectedAdminRoute permission="team"><TeamManager /></ProtectedAdminRoute>} />
                <Route path="employees" element={<ProtectedAdminRoute permission="employees"><EmployeesManager /></ProtectedAdminRoute>} />
                <Route path="activity-logs" element={<ProtectedAdminRoute permission="activity_logs"><ActivityLogsPage /></ProtectedAdminRoute>} />
                <Route path="bulk-whatsapp" element={<ProtectedAdminRoute permission="bulk_whatsapp"><BulkWhatsAppPage /></ProtectedAdminRoute>} />
                <Route path="whatsapp-chat" element={<ProtectedAdminRoute permission="bulk_whatsapp"><WhatsAppChatPage /></ProtectedAdminRoute>} />
                <Route path="whatsapp-templates" element={<ProtectedAdminRoute permission="bulk_whatsapp"><WhatsAppTemplatesPage /></ProtectedAdminRoute>} />
                <Route path="whatsapp-leads" element={<ProtectedAdminRoute permission="bulk_whatsapp"><WhatsAppLeadsPage /></ProtectedAdminRoute>} />
                <Route path="customer-lookup" element={<ProtectedAdminRoute permission="customer_lookup"><CustomerLookupPage /></ProtectedAdminRoute>} />
                <Route path="database-export" element={<ProtectedAdminRoute permission="settings"><DatabaseExportPage /></ProtectedAdminRoute>} />
                <Route path="product-feed" element={<ProtectedAdminRoute permission="marketing"><ProductFeedPage /></ProtectedAdminRoute>} />
                <Route path="product-views" element={<ProtectedAdminRoute permission="visitor_analytics"><ProductViewsPage /></ProtectedAdminRoute>} />
                <Route path="push-notifications" element={<ProtectedAdminRoute permission="bulk_whatsapp"><PushNotificationsPage /></ProtectedAdminRoute>} />
                <Route path="marketing-cost" element={<ProtectedAdminRoute permission="analytics"><MarketingCostPage /></ProtectedAdminRoute>} />
                <Route path="suppliers" element={<ProtectedAdminRoute permission="settings"><SuppliersPage /></ProtectedAdminRoute>} />
                <Route path="whatsapp-marketing-report" element={<ProtectedAdminRoute permission="bulk_whatsapp"><WhatsAppMarketingReportPage /></ProtectedAdminRoute>} />
                <Route path="ads" element={<ProtectedAdminRoute permission="ads"><AdsPage /></ProtectedAdminRoute>} />
                <Route path="bi" element={<ProtectedAdminRoute permission="business_intelligence"><BIOverviewPage /></ProtectedAdminRoute>} />
                <Route path="bi/products" element={<ProtectedAdminRoute permission="business_intelligence"><BIProductsPage /></ProtectedAdminRoute>} />
                <Route path="bi/customers" element={<ProtectedAdminRoute permission="business_intelligence"><BICustomersPage /></ProtectedAdminRoute>} />
                <Route path="bi/returns" element={<ProtectedAdminRoute permission="business_intelligence"><BIReturnsPage /></ProtectedAdminRoute>} />
                <Route path="bi/recommendations" element={<ProtectedAdminRoute permission="business_intelligence"><BIRecommendationsPage /></ProtectedAdminRoute>} />
                <Route path="bi/inventory" element={<ProtectedAdminRoute permission="business_intelligence"><BIInventoryPage /></ProtectedAdminRoute>} />
                <Route path="bi/settings" element={<ProtectedAdminRoute permission="business_intelligence"><BISettingsPage /></ProtectedAdminRoute>} />
                <Route path="site-lock" element={<ProtectedAdminRoute permission="site_lock"><SiteLockPage /></ProtectedAdminRoute>} />
                <Route path="supplier-order-ai" element={<ProtectedAdminRoute permission="products"><SupplierOrderAIPage /></ProtectedAdminRoute>} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
            <VisitorTracker />
            <PushPrompt />
            <WhatsAppButton />
            <LiveChatWidget />
            <MobileBottomNav />
            <FacebookPixelProvider />
            </LanguageProvider>
          </BrowserRouter>
        </AdminAuthProvider>
      </CartProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
