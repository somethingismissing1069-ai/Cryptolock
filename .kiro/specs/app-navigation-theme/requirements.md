# Requirements Document

## Introduction

CryptoLock is a file encryption web application built with React, TypeScript, and Tailwind CSS. Currently, authenticated users land on the Dashboard page but have no navigation mechanism to access other sections of the application (Upload, Files, Profile, Settings) or log out. The app also lacks a dark mode option. This feature introduces a persistent navigation layout for all authenticated pages and a theme system with dark/light mode toggle, making the application feel cohesive, navigable, and polished.

## Glossary

- **App_Layout**: A React layout component that wraps all authenticated (protected) pages and provides persistent navigation and theme context
- **Sidebar**: A vertical navigation panel positioned on the left side of the viewport displaying navigation links, user information, and the theme toggle
- **Navigation_Link**: A clickable element in the Sidebar that routes the user to a specific page within the application
- **Theme_Context**: A React context provider that manages the current theme state (dark or light) and exposes a toggle function to child components
- **Theme_Toggle**: A UI control within the Sidebar that allows users to switch between dark and light visual themes
- **Active_Indicator**: A visual style applied to the Navigation_Link corresponding to the current route, distinguishing it from inactive links
- **localStorage**: The browser Web Storage API used to persist user theme preference across sessions

## Requirements

### Requirement 1: App Layout with Sidebar Navigation

**User Story:** As an authenticated user, I want a persistent sidebar navigation visible on every page, so that I can easily move between sections of the application without feeling stuck.

#### Acceptance Criteria

1. WHEN an authenticated user navigates to any protected route, THE App_Layout SHALL render a Sidebar as a fixed vertical panel on the left side of the viewport alongside the page content
2. THE Sidebar SHALL display Navigation_Links for the following pages in top-to-bottom order: Dashboard, Upload, Files, Profile, and Settings
3. THE Sidebar SHALL display a Logout button that is visually separated from Navigation_Links by placement in a distinct section (e.g., bottom of the sidebar, separated by a border or spacing of at least 8 pixels)
4. WHEN the user clicks a Navigation_Link, THE App_Layout SHALL navigate the user to the corresponding route using client-side routing without a full page reload
5. WHEN the user clicks the Logout button, THE App_Layout SHALL invoke the logout function from AuthContext and redirect the user to the login page
6. THE Sidebar SHALL display the authenticated user's name and email address as retrieved from AuthContext, each truncated with an ellipsis if the text exceeds the Sidebar width
7. IF the authenticated user's name or email is unavailable from AuthContext, THEN THE Sidebar SHALL omit the user information section without rendering empty or broken elements
8. THE Sidebar SHALL remain visible at a fixed position and retain identical structure and navigation items across all protected pages during navigation

### Requirement 2: Active Navigation State

**User Story:** As a user, I want to see which page I am currently on highlighted in the navigation, so that I always know my location within the app.

#### Acceptance Criteria

1. WHILE the user is on a specific protected route, THE Sidebar SHALL apply an Active_Indicator style to the Navigation_Link that corresponds to the current route
2. THE Active_Indicator SHALL be visually distinguishable from inactive Navigation_Links through background color, text color, or both
3. WHEN the user navigates to a different page, THE Sidebar SHALL update the Active_Indicator to reflect the new current route

### Requirement 3: Dark and Light Theme Support

**User Story:** As a user, I want to switch between dark and light themes, so that I can use the application comfortably in different lighting conditions.

#### Acceptance Criteria

1. THE Theme_Context SHALL provide a current theme value that is either "dark" or "light"
2. THE Theme_Context SHALL provide a toggle function that switches the theme from dark to light or from light to dark
3. WHEN the theme is set to "dark", THE App_Layout SHALL apply Tailwind CSS dark mode utility classes to the Sidebar, page background, cards, and text elements within protected pages such that background colors are dark (e.g., gray-800 or darker) and text colors are light (e.g., gray-100 or lighter)
4. WHEN the theme is set to "light", THE App_Layout SHALL apply Tailwind CSS light mode styles to the Sidebar, page background, cards, and text elements within protected pages such that background colors are light (e.g., white or gray-50) and text colors are dark (e.g., gray-800 or darker)
5. THE Theme_Toggle SHALL be located within the Sidebar so it is accessible from any protected page
6. WHEN the user activates the Theme_Toggle, THE App_Layout SHALL apply the new theme styles within 100 milliseconds without a full page reload
7. THE Theme_Toggle SHALL display a visual indicator communicating the current active theme (e.g., a sun icon for light mode, a moon icon for dark mode) and a text label describing the mode it will switch to
8. IF a component calls the useTheme hook outside of a ThemeProvider, THEN THE Theme_Context SHALL throw an error indicating that useTheme must be used within a ThemeProvider

### Requirement 4: Theme Preference Persistence

**User Story:** As a user, I want my theme preference saved so that the app remembers my choice when I return.

#### Acceptance Criteria

1. WHEN the user changes the theme using the Theme_Toggle, THE Theme_Context SHALL persist the selected theme value to localStorage
2. WHEN the application initializes, THE Theme_Context SHALL read the stored theme preference from localStorage and apply it; IF the stored value is not one of "dark" or "light", THEN THE Theme_Context SHALL discard the stored value and default to the "light" theme
3. IF no theme preference exists in localStorage, THEN THE Theme_Context SHALL default to the "light" theme
4. WHEN the theme is set to "dark", THE Theme_Context SHALL add the "dark" class to the HTML document root element to enable Tailwind CSS dark mode utilities; WHEN the theme is set to "light", THE Theme_Context SHALL remove the "dark" class from the HTML document root element
5. IF localStorage is unavailable or a write operation fails, THEN THE Theme_Context SHALL continue operating with the selected theme for the current session without interrupting the user experience

### Requirement 5: Responsive Sidebar Behavior

**User Story:** As a user on a mobile device, I want the navigation to adapt to smaller screens, so that I can still access all pages without the sidebar consuming the entire viewport.

#### Acceptance Criteria

1. WHILE the viewport width is below 768 pixels, THE Sidebar SHALL be hidden by default and a toggle button SHALL be visible in a fixed position at the top of the viewport to open the Sidebar
2. WHEN the user clicks the mobile toggle button, THE Sidebar SHALL appear as an overlay above the page content with a semi-transparent backdrop covering the remaining viewport area, and the underlying page content SHALL NOT be scrollable while the overlay is open
3. WHEN the user selects a Navigation_Link on a mobile viewport, THE Sidebar SHALL automatically close and the backdrop SHALL be removed
4. WHILE the viewport width is 768 pixels or above, THE Sidebar SHALL be permanently visible alongside the page content and the toggle button SHALL NOT be displayed
5. WHEN the user clicks the backdrop area outside the Sidebar while the overlay is open, THE Sidebar SHALL close and the backdrop SHALL be removed
6. IF the viewport width changes from below 768 pixels to 768 pixels or above while the Sidebar overlay is open, THEN THE Sidebar SHALL transition to the permanently visible layout and the backdrop SHALL be removed

### Requirement 6: Accessible Navigation

**User Story:** As a user relying on assistive technology, I want the navigation to be properly structured and labeled, so that I can navigate the application effectively.

#### Acceptance Criteria

1. THE Sidebar SHALL use a semantic HTML nav element with an aria-label of "Main navigation"
2. THE Navigation_Links SHALL be implemented as anchor elements or elements with appropriate ARIA roles
3. THE Active_Indicator state SHALL be communicated to assistive technology using aria-current set to "page" on the active Navigation_Link
4. THE Theme_Toggle SHALL have an accessible label that communicates the current theme state and the action it will perform

### Requirement 7: Quick Upload Access

**User Story:** As a user, I want prominent access to the file upload function, so that I can quickly encrypt and upload files without navigating through multiple steps.

#### Acceptance Criteria

1. THE Sidebar SHALL display a visually prominent Upload button or Navigation_Link that is styled distinctly from other navigation items
2. WHEN the user clicks the Upload action in the Sidebar, THE App_Layout SHALL navigate the user to the Upload page
