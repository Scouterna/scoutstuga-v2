import React, { useEffect } from "react";
import { useRecoilValue, useResetRecoilState } from "recoil";
import { adminState } from "../store/admin_state";
import { listingsVersion } from "../store/listings_version";
import { loadedAccommodations } from "../store/loaded_accommodations";
import { mapData } from "../store/map_data";
import { profileState } from "../store/profile_state";

const HardResetComponent = () => {
  const version = useRecoilValue(listingsVersion);
  const resetAdminAccommodations = useResetRecoilState(adminState);
  const resetHomeAccommodations = useResetRecoilState(loadedAccommodations);
  const resetMapAccommodations = useResetRecoilState(mapData);
  const resetProfileAccommodations = useResetRecoilState(profileState);

  useEffect(() => {
    if (version > 0) {
      resetAdminAccommodations();
      resetHomeAccommodations();
      resetMapAccommodations();
      resetProfileAccommodations();
    }

    // eslint-disable-next-line
  }, [version]);

  return <></>;
};

export default HardResetComponent;
