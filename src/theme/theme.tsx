import { createTheme, alpha } from "@mui/material/styles";
import { bodyFont, brand, cutShape, headingFont } from "./brand";

let theme = createTheme({
  breakpoints: {
    values: {
      xs: 0,
      sm: 400,
      md: 768,
      lg: 990,
      xl: 1200,
    },
  },
  palette: {
    primary: {
      main: brand.scoutbla,
      dark: brand.scoutblaHover,
    },
    secondary: {
      main: brand.gul,
      dark: brand.gulLight,
      contrastText: brand.scoutbla,
    },
    error: {
      main: brand.red,
    },
    info: {
      main: brand.himmelLight,
    },
    text: {
      primary: brand.scoutbla,
      secondary: brand.neutral700,
    },
    background: {
      default: brand.dis,
      paper: brand.sno,
    },
    contrastThreshold: 4.5,
  },
  typography: {
    fontFamily: bodyFont,
  },
});

theme.typography.h1 = {
  fontFamily: headingFont,
  fontWeight: 600,
  lineHeight: 1.1,
  fontSize: "2.1875rem",
  [theme.breakpoints.up("sm")]: {
    fontSize: "2.5rem",
  },
  [theme.breakpoints.up("md")]: {
    fontSize: "2.8125rem",
  },
  [theme.breakpoints.up("lg")]: {
    fontSize: "3.4375rem",
  },
  [theme.breakpoints.up("xl")]: {
    fontSize: "4.0625rem",
    marginBottom: "1.25rem",
  },
};

theme.typography.h2 = {
  fontFamily: headingFont,
  fontWeight: 600,
  lineHeight: 1.15,
  fontSize: "1.5625rem",
  marginBottom: "1.75rem",
  color: theme.palette.text.primary,
  [theme.breakpoints.up("sm")]: {
    fontSize: "1.875rem",
  },
  [theme.breakpoints.up("md")]: {
    fontSize: "2.1875rem",
  },
  [theme.breakpoints.up("lg")]: {
    fontSize: "2.5rem",
  },
  [theme.breakpoints.up("xl")]: {
    fontSize: "2.8125rem",
  },
};

theme.typography.h3 = {
  fontFamily: headingFont,
  fontWeight: 600,
  lineHeight: 1.3,
  fontSize: "1.25rem",
  marginBottom: "0.25rem",
  [theme.breakpoints.up("sm")]: {
    fontSize: "1.375rem",
  },
  [theme.breakpoints.up("md")]: {
    fontSize: "1.5625rem",
    marginBottom: "0.5rem",
  },
  [theme.breakpoints.up("xl")]: {
    fontSize: "1.875rem",
  },
};

theme.typography.h4 = { fontFamily: bodyFont, fontSize: "1.125rem", marginBottom: "0.5rem", fontWeight: 700 };

theme.typography.subtitle2 = {
  fontFamily: bodyFont,
  fontSize: "0.9375rem",
  color: theme.palette.text.primary,
  fontWeight: 700,
};

theme.components = {
  MuiLink: {
    styleOverrides: {
      root: {
        "&:hover": {
          color: brand.hav,
        },
      },
    },
  },
  MuiFormLabel: {
    styleOverrides: {
      root: {
        fontWeight: 700,
        fontSize: "0.9375rem",
        color: theme.palette.text.primary,
        "&.Mui-focused": {
          color: theme.palette.text.primary,
        },
      },
    },
  },
  MuiInputLabel: {
    styleOverrides: {
      outlined: {
        transform: "translate(14px, 0px) scale(1)",
        "&.MuiInputLabel-shrink": {
          transform: "translate(14px, 0px) scale(1)",
        },
      },
      shrink: {
        transform: "translate(14px, 0px) scale(1)",
      },
      asterisk: {
        color: theme.palette.error.main,
      },
    },
  },
  MuiOutlinedInput: {
    styleOverrides: {
      root: {
        marginTop: "1.3rem",
        background: brand.sno,
        minHeight: "3.125rem",
        borderRadius: "4px",
        [theme.breakpoints.up("xl")]: {
          minHeight: "3.75rem",
        },
        "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
          borderColor: brand.hav,
          borderWidth: "2px",
        },
        "&.Mui-error": {
          backgroundColor: alpha(theme.palette.error.main, 0.1),
        },
        "& legend": {
          width: 0,
        },
      },
      input: {
        minHeight: "3.125rem",
        boxSizing: "border-box",
        [theme.breakpoints.up("xl")]: {
          minHeight: "3.75rem",
        },
      },
      notchedOutline: {
        borderColor: brand.neutral500,
        transition: "all 0.3s ease",
      },
    },
  },
  MuiButton: {
    styleOverrides: {
      root: {
        height: "3.125rem",
        padding: "0 16px",
        borderRadius: "4px",
        fontWeight: 500,
        fontSize: "1rem",
        textTransform: "none",
        "&.Mui-focusVisible": {
          outline: `2px solid ${brand.hav}`,
          outlineOffset: "2px",
          clipPath: "none",   // or it would cut off the outline
        },
        lineHeight: 1.4,
        [theme.breakpoints.up("xl")]: {
          height: "3.75rem",
        },
      },
      contained: {
        borderRadius: 0,
        clipPath: cutShape,
        "&.Mui-disabled": {
          backgroundColor: theme.palette.primary.main,
          opacity: 0.4,
          color: "white",
        },
      },
      containedSizeSmall: {
        padding: "0 24px",
        height: "2.5rem",
      },
      outlinedPrimary: {
        backgroundColor: "transparent",
        color: theme.palette.primary.main,
        border: `1px solid ${brand.scoutbla}`,
        "&:hover": {
          backgroundColor: brand.himmelLight,
          border: `1px solid ${brand.scoutbla}`,
        },
        "&.Mui-disabled": {
          backgroundColor: "transparent",
          color: theme.palette.primary.main,
          opacity: 0.4,
          border: `1px solid ${brand.scoutbla}`,
        },
      },
      outlinedSizeSmall: {
        padding: "0 24px",
        height: "2.5rem",
      },
      textPrimary: {
        height: "auto",
        color: brand.hav,
        textDecoration: "underline",
        "&:hover": {
          backgroundColor: "transparent",
          color: brand.scoutbla,
          textDecoration: "underline",
        },
      },
      containedPrimary: {
        "&:hover": {
          backgroundColor: brand.scoutblaHover,
        },
      },
    },
  },
  MuiCard: {
    styleOverrides: {
      root: {
        borderRadius: "8px",
      },
    },
  },
  MuiDialog: {
    styleOverrides: {
      paper: {
        borderRadius: "12px",
      },
    },
  },
  MuiChip: {
    styleOverrides: {
      root: {
        fontWeight: 500,
      },
    },
  },
  MuiIconButton: {
    styleOverrides: {
      root: {
        "&:hover": {
          backgroundColor: "transparent",
          color: theme.palette.primary.main,
        },
      },
      colorPrimary: {
        "&:hover": {
          backgroundColor: "transparent",
        },
      },
    },
  },
  MuiCheckbox: {
    styleOverrides: {
      colorPrimary: {
        "&.Mui-checked": {
          "&:hover": {
            backgroundColor: "transparent",
          },
        },
      },
    },
  },
  MuiListItem: {
    styleOverrides: {
      gutters: {
        paddingLeft: 0,
      },
    },
  },
  MuiListItemIcon: {
    styleOverrides: {
      root: {
        minWidth: "1rem",
        marginRight: ".75rem",
      },
    },
  },
  MuiStepper: {
    styleOverrides: {
      root: {
        padding: 0,
      },
    },
  },
  MuiStepIcon: {
    styleOverrides: {
      root: {
        width: "3rem",
        height: "3rem",
        color: brand.himmel,
        zIndex: 1,
        [theme.breakpoints.down("xs")]: {
          width: "2rem",
          height: "2rem",
        },
        // The number is white on the steps that are done or open, and dark on the light ones
        "&:not(.Mui-active):not(.Mui-completed) .MuiStepIcon-text": {
          fill: brand.scoutbla,
        },
      },
    },
  },
  MuiStepConnector: {
    styleOverrides: {
      alternativeLabel: {
        top: "1.5rem",
        [theme.breakpoints.down("xs")]: {
          top: "1rem",
          left: "calc(-50% + 15px)",
          right: "calc(-50% + 15px)",
          width: "3rem",
        },
      },
      line: {
        borderColor: brand.himmel,
        borderTopWidth: 4,
      },
    },
  },
  MuiStep: {
    styleOverrides: {
      root: {
        borderColor: "red",
      },
    },
  },
  MuiStepLabel: {
    styleOverrides: {
      labelContainer: {
        [theme.breakpoints.down("xs")]: {
          display: "none",
        },
      },
    },
  },
  MuiTabs: {
    styleOverrides: {
      indicator: {
        top: 0,
        height: "4px",
      },
    },
  },
  MuiTab: {
    styleOverrides: {
      root: {
        fontSize: "1rem",
        fontWeight: 500,
        textTransform: "none",
        background: brand.neutral200,
        width: "50%",
        maxWidth: "100%",
        "&.Mui-selected": {
          backgroundColor: brand.himmel,
          color: theme.palette.primary.main,
        },
        [theme.breakpoints.up("xl")]: {
          maxWidth: 264,
        },
      },
      labelIcon: {
        minHeight: "auto",
        height: "3.75rem",
      },
    },
  },
};

// props: {
//   MuiTextField: {
//     variant: "outlined",
//   },
//   MuiInputLabel: {
//     shrink: true,
//     disableAnimation: true,
//   },
// },

export default theme;
