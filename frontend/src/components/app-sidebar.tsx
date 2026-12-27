import * as React from "react";

import { NavMain } from "@/components/nav-main";
import { NavUser, NavUserSkeleton } from "@/components/nav-user";
import { getAvatarUrl } from "@/common/avatar";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  LayoutDashboardIcon,
  Tickets,
  CommandIcon,
  CircleUserRoundIcon,
  ShieldIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";

// Sidebar sections (D-46)
const navWork = [
  {
    title: "Dashboard",
    url: "/",
    icon: <LayoutDashboardIcon />,
  },
  {
    title: "My Tickets",
    url: "/tickets",
    icon: <Tickets />,
  },
];

const navAccount = [
  {
    title: "Profile",
    url: "/account/profile",
    icon: <CircleUserRoundIcon />,
  },
  {
    title: "Security",
    url: "/account/security",
    icon: <ShieldIcon />,
  },
];

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { session } = useAuth();
  const { setOpenMobile } = useSidebar();

  const getProfile = async () => {
    const response = await fetch("/api/profile", {
      headers: {
        Authorization: `Bearer ${session?.access_token}`,
      },
    });

    if (!response.ok) {
      throw new Error("Failed to fetch profile");
    }

    return await response.json();
  };

  const {
    data: profile,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["profile"],
    queryFn: getProfile,
  });

  const avatar = getAvatarUrl(session?.user);

  return (
    <Sidebar
      collapsible="offcanvas"
      {...props}
    >
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            {/* Only the icon links home; the name is plain text */}
            <div className="flex items-center gap-1">
              <Link
                to="/"
                aria-label="Go to dashboard"
                onClick={() => setOpenMobile(false)}
                className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors duration-200 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-hidden"
              >
                <CommandIcon className="size-5" />
              </Link>
              <span className="text-base font-semibold">Chronos Desk</span>
            </div>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain
          label="Work"
          items={navWork}
        />
        <NavMain
          label="Account"
          items={navAccount}
        />
      </SidebarContent>
      <SidebarFooter>
        {/* Only the user menu needs the profile, so the rest of the sidebar
            renders straight away and just this part waits */}
        {isLoading ? (
          <NavUserSkeleton />
        ) : error || !profile ? (
          <p className="px-2 py-3 text-sm text-destructive">
            Couldn't load your profile
          </p>
        ) : (
          <NavUser user={{ ...profile, avatar }} />
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
