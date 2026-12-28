import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useRecoilState, useSetRecoilState } from "recoil";
import { Alert, Snackbar } from "@mui/material";
import { authUser } from "../../store/auth_user";
import { modalsState } from "../../store/modals_state";
import { getMe, logIn } from "../../utils/api";

const LoginModal = () => {
  const [modals, setModals] = useRecoilState(modalsState);
  const setUser = useSetRecoilState(authUser);
  const [failed, setFailed] = useState(() => new URLSearchParams(window.location.search).get("login") === "failed");
  const [t] = useTranslation("common");

  useEffect(() => {
    getMe()
      .then((me) => {
        if (me) setUser(me);
      })
      .catch(console.error);
    // eslint-disable-next-line
  }, []);

  useEffect(() => {
    if (modals.loginModal) {
      setModals({ ...modals, loginModal: false });
      logIn();
    }
    // eslint-disable-next-line
  }, [modals.loginModal]);

  return (
    <Snackbar open={failed} onClose={() => setFailed(false)} anchorOrigin={{ vertical: "top", horizontal: "center" }}>
      <Alert severity="error" variant="filled" onClose={() => setFailed(false)}>
        {t("login_failed")}
      </Alert>
    </Snackbar>
  );
};

export default LoginModal;
