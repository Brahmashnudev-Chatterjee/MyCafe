import { BrowserRouter, Link, Route, Routes, useLocation } from "react-router-dom";
import { lazy, Suspense, useLayoutEffect } from "react";
import { MotionConfig } from "framer-motion";
import { AuthProvider } from "./context/AuthContext";
import { NotificationProvider } from "./context/NotificationContext";
import { OrderCartProvider } from "./context/OrderCartContext";
import { ProtectedRoute, PublicOnlyRoute } from "./guards/RouteGuards";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import PublicLayout from "./components/PublicLayout";
import Home from "./pages/public/Home";
import About from "./pages/public/About";
import ServicesBlogs from "./pages/public/ServicesBlogs";
import Enquiry from "./pages/public/Enquiry";
import PortalLayout from "./components/PortalLayout";
import LoadingSkeleton from "./components/LoadingSkeleton";
import cafeRasaBackground from "../../background.png";

const Analytics = lazy(() => import("./pages/admin/Analytics"));
const Menu = lazy(() => import("./pages/user/Menu"));
const Cart = lazy(() => import("./pages/user/Cart"));
const Orders = lazy(() => import("./pages/user/Orders"));
const Bills = lazy(() => import("./pages/user/Bills"));
const Reviews = lazy(() => import("./pages/user/Reviews"));
const MenuOperations = lazy(() => import("./pages/admin/MenuOperations"));
const Kitchen = lazy(() => import("./pages/admin/Kitchen"));
const Billing = lazy(() => import("./pages/admin/Billing"));
const Users = lazy(() => import("./pages/admin/Users"));
const Expenses = lazy(() => import("./pages/admin/Expenses"));
const Offers = lazy(() => import("./pages/admin/Offers"));
const Blogs = lazy(() => import("./pages/admin/Blogs"));
const Enquiries = lazy(() => import("./pages/admin/Enquiries"));

function AppRoutes() {
  const location = useLocation();
  useLayoutEffect(() => {
    if (!location.hash) window.scrollTo(0, 0);
  }, [location.pathname, location.hash]);

  return (
    <div className="route-stage" style={{ "--cafe-cover-art": `url(${cafeRasaBackground})` }}>
      <Suspense fallback={<div className="route-loading"><LoadingSkeleton lines={4} /></div>}>
        <Routes location={location}>
          <Route element={<PublicLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/about" element={<About />} />
            <Route path="/menu" element={<Menu publicView />} />
            <Route path="/services" element={<ServicesBlogs />} />
            <Route path="/journal/:slug" element={<ServicesBlogs />} />
            <Route path="/enquiry" element={<Enquiry />} />
            <Route path="*" element={
              <section className="content-page not-found">
                <h1>Page not found</h1>
                <p>Check the address or return to the Café Rasa homepage.</p>
                <Link className="button" to="/">Return home</Link>
              </section>
            } />
          </Route>
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
          </Route>

          <Route element={<ProtectedRoute role="user" />}>
            <Route element={<PortalLayout role="user" />}>
              <Route path="/user/dashboard" element={<Dashboard />} />
              <Route path="/user/menu" element={<Menu />} />
              <Route path="/user/cart" element={<Cart />} />
              <Route path="/user/orders" element={<Orders />} />
              <Route path="/user/bills" element={<Bills />} />
              <Route path="/user/reviews" element={<Reviews />} />
            </Route>
          </Route>
          <Route element={<ProtectedRoute role="admin" />}>
            <Route element={<PortalLayout role="admin" />}>
              <Route path="/admin/dashboard" element={<Analytics />} />
              <Route path="/admin/menu" element={<MenuOperations />} />
              <Route path="/admin/kitchen" element={<Kitchen />} />
              <Route path="/admin/billing" element={<Billing />} />
              <Route path="/admin/analytics" element={<Analytics />} />
              <Route path="/admin/users" element={<Users />} />
              <Route path="/admin/expenses" element={<Expenses />} />
              <Route path="/admin/offers" element={<Offers />} />
              <Route path="/admin/blogs" element={<Blogs />} />
              <Route path="/admin/enquiries" element={<Enquiries />} />
            </Route>
          </Route>
        </Routes>
      </Suspense>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <MotionConfig reducedMotion="user">
        <AuthProvider>
          <NotificationProvider>
            <OrderCartProvider>
              <AppRoutes />
            </OrderCartProvider>
          </NotificationProvider>
        </AuthProvider>
      </MotionConfig>
    </BrowserRouter>
  );
}
