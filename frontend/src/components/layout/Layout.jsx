import React, { Fragment, useState, useEffect, useRef } from 'react';
import { Outlet, Link, useLocation, useNavigationType } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { usePermissions } from '../../hooks/usePermissions';
import { usePageTitle } from '../../hooks/usePageTitle';
import { PERMISSIONS } from '../../utils/permissions';
import ThemeToggle from '../common/ThemeToggle';
import {
  HomeIcon,
  UsersIcon,
  UserGroupIcon,
  BuildingOfficeIcon,
  DocumentTextIcon,
  WrenchScrewdriverIcon,
  CurrencyDollarIcon,
  ClipboardDocumentListIcon,
  ClockIcon,
  Bars3Icon,
  XMarkIcon,
  ArrowRightOnRectangleIcon,
  UserCircleIcon,
  Cog6ToothIcon,
  ChevronUpDownIcon,
} from '@heroicons/react/24/outline';

const navigation = [
  { name: 'Dashboard', to: '/', icon: HomeIcon },
  { name: 'Properties', to: '/properties', icon: BuildingOfficeIcon },
  { name: 'Leases', to: '/leases', icon: DocumentTextIcon },
  { name: 'Maintenance', to: '/maintenance', icon: WrenchScrewdriverIcon },
  { name: 'Leasing pipeline', to: '/deals', icon: CurrencyDollarIcon },
  { name: 'Contacts', to: '/contacts', icon: UsersIcon },
  { name: 'Tasks', to: '/tasks', icon: ClipboardDocumentListIcon },
  { name: 'Activities', to: '/activities', icon: ClockIcon },
  { name: 'Team', to: '/team', icon: UserGroupIcon, permission: PERMISSIONS.USERS_VIEW },
];

/** The links to each section, for the sidebar on a desktop and the menu on a phone. */
const NavLinks = ({ linkClass, iconClass, onNavigate }) => {
  const { pathname } = useLocation();
  const { hasPermission } = usePermissions();

  return navigation.filter((item) => !item.permission || hasPermission(item.permission)).map((item) => {
    const Icon = item.icon;
    const isActive = pathname === item.to || (item.to !== '/' && pathname.startsWith(`${item.to}/`));
    return (
      <Link
        key={item.name}
        to={item.to}
        className={`group flex items-center px-2 py-2 font-medium rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${linkClass} ${
          isActive
            ? 'bg-blue-100 text-blue-900 dark:bg-blue-900/50 dark:text-blue-100'
            : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-100'
        }`}
        onClick={onNavigate}
        aria-current={isActive ? 'page' : undefined}
      >
        <Icon className={`h-6 w-6 ${iconClass}`} />
        {item.name}
      </Link>
    );
  });
};

/**
 * The button for the signed-in person and the menu it opens. The page holds two
 * of these, one for desktops and one for phones, so each keeps its own state
 * and only a press outside that same one closes it.
 */
const ProfileMenu = ({ buttonClass, panelClass, children }) => {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const menuRef = useRef(null);
  const buttonRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    // A pointer event covers a mouse, a finger and a pen alike.
    const handlePointerDown = (event) => {
      if (!menuRef.current?.contains(event.target)) setOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        ref={buttonRef}
        onClick={() => setOpen(!open)}
        className={`focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${buttonClass}`}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="User menu"
      >
        {children}
      </button>

      {open && (
        <div
          className={`absolute bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg py-2 z-50 ${panelClass}`}
          role="menu"
          aria-label="User account menu"
        >
          <div className="px-3 py-2 border-b border-gray-100 dark:border-gray-700">
            <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{user?.name}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{user?.email}</p>
          </div>
          <Link
            to="/account"
            onClick={() => setOpen(false)}
            className="flex items-center w-full px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-inset"
            role="menuitem"
          >
            <Cog6ToothIcon className="h-4 w-4 mr-2" />
            Account settings
          </Link>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              logout();
            }}
            className="flex items-center w-full px-3 py-2 text-sm text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-inset"
            role="menuitem"
          >
            <ArrowRightOnRectangleIcon className="h-4 w-4 mr-2" />
            Sign Out
          </button>
        </div>
      )}
    </div>
  );
};

const sectionName = (pathname) => (
  pathname.startsWith('/account') ? 'Account settings'
    : navigation.find(({ to }) => to !== '/' && pathname.startsWith(to))?.name || 'Dashboard'
);

/**
 * Changes each time the person goes somewhere, also to the page they are on
 * with other filters. A list replacing its own address is not a visit.
 */
const useVisit = () => {
  const { key } = useLocation();
  const type = useNavigationType();
  const [visit, setVisit] = useState(key);
  if (type !== 'REPLACE' && visit !== key) setVisit(key);
  return visit;
};

const Layout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user } = useAuth();
  const sidebarRef = useRef(null);
  const openButtonRef = useRef(null);
  const mainRef = useRef(null);
  const { pathname } = useLocation();
  const visit = useVisit();

  // A page about one record puts that record's name here once it is loaded.
  usePageTitle(sectionName(pathname));

  // A new page starts at its top, and the keyboard starts there too: the link
  // that was followed is gone, which would leave a screen reader silent.
  const shownPath = useRef(pathname);
  useEffect(() => {
    if (shownPath.current === pathname) return;
    shownPath.current = pathname;
    document.documentElement.scrollTop = 0;
    mainRef.current.focus({ preventScroll: true });
  }, [pathname]);

  // While the mobile menu is open, focus stays inside it; Escape closes it, and
  // closing it returns focus to the button that opened it. It also closes when the
  // window becomes wide enough (Tailwind's lg) for the sidebar to replace it.
  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const opener = openButtonRef.current;
    const controls = [...sidebarRef.current.querySelectorAll('a[href], button')];
    const first = controls[0];
    const last = controls[controls.length - 1];
    first.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setSidebarOpen(false);
      if (event.key !== 'Tab') return;
      const leaving = document.activeElement === (event.shiftKey ? first : last);
      if (leaving || !sidebarRef.current.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    const handleResize = () => { if (window.innerWidth >= 1024) setSidebarOpen(false); };
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
      opener?.focus();
    };
  }, [sidebarOpen]);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex">
      {/* Mobile sidebar */}
      <div
        ref={sidebarRef}
        className={`fixed inset-0 z-40 lg:hidden ${sidebarOpen ? 'flex' : 'hidden'}`}
        role="dialog"
        aria-modal="true"
        aria-label="Navigation menu"
      >
        <div className="fixed inset-0 bg-gray-600 bg-opacity-75" onClick={() => setSidebarOpen(false)} aria-hidden="true"></div>
        <div className="relative flex-1 flex flex-col max-w-xs w-full bg-white dark:bg-gray-800">
          <div className="absolute top-0 right-0 -mr-12 pt-2">
            <button
              className="ml-1 flex items-center justify-center h-10 w-10 rounded-full focus:outline-none focus:ring-2 focus:ring-inset focus:ring-white"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close navigation menu"
            >
              <XMarkIcon className="h-6 w-6 text-white" />
            </button>
          </div>
          <div className="flex-1 h-0 pt-5 pb-4 overflow-y-auto">
            <div className="flex-shrink-0 flex items-center justify-between px-4">
              <h1 className="text-2xl font-bold text-blue-600 dark:text-blue-400">FlowCRM</h1>
              <ThemeToggle />
            </div>
            <nav className="mt-5 px-2 space-y-1" aria-label="Main navigation">
              <NavLinks linkClass="text-base" iconClass="mr-4" onNavigate={() => setSidebarOpen(false)} />
            </nav>
          </div>
        </div>
      </div>

      {/* Desktop sidebar */}
      <div className="hidden lg:flex lg:flex-shrink-0">
        <div className="flex flex-col w-64">
          <div className="flex-1 flex flex-col min-h-0 border-r border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
            <div className="flex-1 flex flex-col pt-5 pb-4 overflow-y-auto">
              <div className="flex items-center justify-between flex-shrink-0 px-4">
                <h1 className="text-2xl font-bold text-blue-600 dark:text-blue-400">FlowCRM</h1>
                <ThemeToggle />
              </div>
              <nav className="mt-5 flex-1 px-2 space-y-1" aria-label="Main navigation">
                <NavLinks linkClass="text-sm" iconClass="mr-3" />
              </nav>
            </div>

            {/* User info */}
            <div className="flex-shrink-0 border-t border-gray-200 dark:border-gray-700 p-4">
              <ProfileMenu
                buttonClass="flex items-center w-full text-left hover:bg-gray-50 dark:hover:bg-gray-700 rounded-lg p-2 transition-colors"
                panelClass="bottom-full left-0 right-0 mb-2"
              >
                <UserCircleIcon className="flex-none h-8 w-8 text-gray-400 dark:text-gray-500" />
                <span className="ml-3 flex-1 min-w-0">
                  <span className="block text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{user?.name}</span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400 capitalize">{user?.role}</span>
                </span>
                <ChevronUpDownIcon className="flex-none h-4 w-4 text-gray-400 dark:text-gray-500" />
              </ProfileMenu>
            </div>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Mobile header */}
        <div className="lg:hidden flex items-center justify-between bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-4 py-2">
          <button
            className="text-gray-500 hover:text-gray-600 dark:text-gray-400 dark:hover:text-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 rounded-md p-1"
            ref={openButtonRef}
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation menu"
          >
            <Bars3Icon className="h-6 w-6" />
          </button>
          <h1 className="text-xl font-semibold text-blue-600 dark:text-blue-400">FlowCRM</h1>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <ProfileMenu
              buttonClass="text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 rounded-md p-1"
              panelClass="right-0 top-full mt-2 w-64"
            >
              <UserCircleIcon className="h-6 w-6" />
            </ProfileMenu>
          </div>
        </div>

        {/* Page content */}
        <main ref={mainRef} tabIndex={-1} className="flex-1 relative overflow-y-auto focus:outline-none" role="main" aria-label="Main content">
          <div className="py-6">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <Fragment key={visit}><Outlet /></Fragment>
            </div>
          </div>
        </main>
      </div>

    </div>
  );
};

export default Layout;
