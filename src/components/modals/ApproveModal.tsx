import { Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Grid } from "@mui/material";
import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { useRecoilState, useSetRecoilState } from "recoil";
import { listingsVersion } from "../../store/listings_version";
import { modalsState } from "../../store/modals_state";
import { approveAccommodation } from "../../utils/api";

const ApproveModal = () => {
  const [modals, setModals] = useRecoilState(modalsState);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const setVersion = useSetRecoilState(listingsVersion);
  const [t] = useTranslation("common");

  const handleClose = () => {
    setModals({
      ...modals,
      approveModal: null,
    });
  };

  const onApprove = () => {
    if (modals.approveModal) {
      setLoading(true);
      approveAccommodation(modals.approveModal.id).then((res) => {
        setLoading(false);
        if (res) {
          setVersion((version) => version + 1);
          handleClose();
        } else {
          setError(true);
        }
      });
    }
  };

  return (
    <Dialog
      open={modals.approveModal !== null}
      onClose={handleClose}
      aria-labelledby="alert-dialog-title"
      aria-describedby="alert-dialog-description"
    >
      <DialogTitle id="alert-dialog-title">{t("approve_listing")}</DialogTitle>
      <DialogContent>
        {loading ? (
          <Grid container alignItems="center" justifyContent="center">
            <CircularProgress />
          </Grid>
        ) : (
          <DialogContentText id="alert-dialog-description">{error ? t("basic_error") : t("approve_listing_message")}</DialogContentText>
        )}
      </DialogContent>
      {!loading && (
        <DialogActions>
          <Button onClick={handleClose} color="primary">
            {t("back")}
          </Button>
          <Button onClick={error ? handleClose : onApprove} color="primary">
            OK
          </Button>
        </DialogActions>
      )}
    </Dialog>
  );
};

export default ApproveModal;
