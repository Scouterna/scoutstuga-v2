import React from "react";
import { makeStyles } from "@mui/styles";

const useStyles = makeStyles({
  hills: {
    position: "absolute",
    left: 0,
    bottom: "-1px",
    width: "100%",
    height: "3rem",
  },
});

interface Props {
  /** The color of the area below */
  color: string;
}

/** The hills from Scouterna's graphic profile, as the edge between two areas. Goes last in a positioned box. */
const Hills = ({ color }: Props) => {
  const classes = useStyles();

  return (
    <svg className={classes.hills} viewBox="0 0 389.6 82.6" preserveAspectRatio="none" aria-hidden="true">
      <path
        fill={color}
        d="M0,12.45V82.6H389.6V26.72L349.52,15.18 322.8,10.93 291.82,20.65H262.07L222.59,4.25 193.14,0 166.11,8.2 126.02,27.33H97.79L64.38,16.09 32.8,8.2Z"
      />
    </svg>
  );
};

export default Hills;
