import { useNavigate } from "react-router-dom";
import { LogOut, Monitor, Moon, Settings, Sun } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { Menu, MenuTrigger, MenuContent, MenuItem, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuSeparator } from "../ui";

// account menu: settings, theme, log out. children = the trigger button.
export default function UserMenu({ onLogout, children, ...contentProps }) {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();

  return (
    <Menu>
      <MenuTrigger>{children}</MenuTrigger>
      <MenuContent className="w-60" {...contentProps}>
        <div className="px-2 py-1.5">
          <p className="text-sm font-medium truncate">{user?.name}</p>
          <p className="text-xs text-muted truncate">{user?.isDemo ? "Demo account" : user?.email}</p>
        </div>
        <MenuSeparator />
        <MenuItem icon={Settings} onSelect={() => navigate("/settings")}>Settings</MenuItem>
        <MenuSeparator />
        <MenuLabel>Theme</MenuLabel>
        <MenuRadioGroup value={theme} onValueChange={setTheme}>
          <MenuRadioItem value="light" icon={Sun}>Light</MenuRadioItem>
          <MenuRadioItem value="dark" icon={Moon}>Dark</MenuRadioItem>
          <MenuRadioItem value="system" icon={Monitor}>System</MenuRadioItem>
        </MenuRadioGroup>
        <MenuSeparator />
        <MenuItem icon={LogOut} onSelect={onLogout}>{user?.isDemo ? "Leave demo" : "Log out"}</MenuItem>
      </MenuContent>
    </Menu>
  );
}
