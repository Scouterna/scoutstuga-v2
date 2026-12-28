import React, { useState } from "react";
import { AppBar, Toolbar, ButtonBase, Avatar, Menu, MenuItem, Button, Link, ListItemText, ListItemIcon, Container, Theme } from "@mui/material";
import { makeStyles } from "@mui/styles";
import AccountCircleRoundedIcon from "@mui/icons-material/AccountCircleRounded";
import { useRecoilState, useRecoilValue, useResetRecoilState } from "recoil";
import { authUser } from "../store/auth_user";
import { useTranslation } from "react-i18next";
import { modalsState } from "../store/modals_state";
import { profileState } from "../store/profile_state";
import { logOut } from "../utils/api";
import PersonIcon from "@mui/icons-material/Person";
import AddCircleOutlineIcon from "@mui/icons-material/AddCircleOutline";
import ExitToAppIcon from "@mui/icons-material/ExitToApp";
import logo from "../assets/scouterna-logo-dis.svg";
import { brand } from "../theme/brand";

const useStyles = makeStyles((theme: Theme) => ({
  appBarLink: {
    marginRight: 20,
  },
  brand: {
    display: "flex",
    alignItems: "center",
    color: brand.dis,
    textDecoration: "none",
    "&:hover": {
      color: brand.dis,
    },
  },
  logo: {
    height: 22,
    [theme.breakpoints.up("md")]: {
      height: 30,
    },
  },
  product: {
    // The logo needs free space around it, as tall as the S in its text
    marginLeft: 12,
    paddingLeft: 8,
    borderLeft: `1px solid ${brand.hav}`,
    fontSize: "1rem",
    fontWeight: 500,
    lineHeight: 1.4,
    [theme.breakpoints.up("md")]: {
      marginLeft: 16,
      paddingLeft: 12,
      fontSize: "1.125rem",
    },
  },
  loginButton: {
    height: "2.5rem",
    whiteSpace: "nowrap",
    backgroundColor: brand.himmel,
    color: brand.scoutbla,
    "&:hover": {
      backgroundColor: brand.himmelLight,
    },
  },
  spacer: {
    height: "64px",
    display: "block",
    width: "100%",
  },
}));

interface Props {
  onNewAccommodationClick: () => void;
  onProfileClick: () => void;
}

const Header = (props: Props) => {
  const user = useRecoilValue(authUser);
  const resetUser = useResetRecoilState(authUser);
  const resetProfile = useResetRecoilState(profileState);
  const classes = useStyles();
  const [menuOpen, setMenuOpen] = useState(false);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [modals, setModals] = useRecoilState(modalsState);
  const [t] = useTranslation("common");

  const onAvatarClick = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
    setMenuOpen(!menuOpen);
  };

  const onLoginClick = async () => {
    setModals({
      ...modals,
      loginModal: true,
    });
  };

  const onLogout = () => {
    resetUser();
    resetProfile();
    logOut().catch(console.error);
  };

  return (
    <React.Fragment>
      <span className={classes.spacer} />
      <AppBar position="fixed" elevation={0} style={{ backgroundColor: brand.scoutbla, height: "64px" }}>
        <Container maxWidth="xl" disableGutters>
          <Toolbar>
            <Link href="/" className={classes.brand} underline="none">
              <img src={logo} alt="Scouterna" className={classes.logo} />
              <span className={classes.product}>Scoutstuga</span>
            </Link>
            <span style={{ flexGrow: 1 }} />
            {user.id.length === 0 ? (
              <Button variant="contained" className={classes.loginButton} disableElevation onClick={onLoginClick}>
                {t("login")}
              </Button>
            ) : (
              <ButtonBase disableRipple onClick={onAvatarClick}>
                <Avatar style={{ backgroundColor: "transparent" }}>
                  <AccountCircleRoundedIcon fontSize="large" style={{ color: brand.dis }} />
                </Avatar>
                <Menu open={menuOpen} anchorEl={anchorEl} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
                  <MenuItem onClick={props.onProfileClick} style={{ padding: "0 1rem" }}>
                    <ListItemIcon>
                      <PersonIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText primary={t("my_profile")} />
                  </MenuItem>
                  <MenuItem onClick={props.onNewAccommodationClick} style={{ padding: "0 1rem" }}>
                    <ListItemIcon>
                      <AddCircleOutlineIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText primary={t("create_new_listing")} />
                  </MenuItem>
                  <MenuItem onClick={onLogout} style={{ padding: "0 1rem" }}>
                    <ListItemIcon>
                      <ExitToAppIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText primary={t("log_out")} />
                  </MenuItem>
                </Menu>
              </ButtonBase>
            )}
          </Toolbar>
        </Container>
      </AppBar>
    </React.Fragment>
  );
};

export default Header;
