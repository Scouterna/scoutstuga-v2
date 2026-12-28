import React from "react";
import { makeStyles } from "@mui/styles";

const useStyles = makeStyles({
  peaks: {
    position: "absolute",
    left: 0,
    bottom: "-1px",
    width: "100%",
    height: "3.5rem",
  },
});

interface Props {
  /** The color of the area below */
  color: string;
}

/** The peaks from Scouterna's graphic guide, as the edge between two areas. Goes last in a positioned box. */
const Peaks = ({ color }: Props) => {
  const classes = useStyles();

  return (
    <svg className={classes.peaks} viewBox="0 0 257.0 61.0" preserveAspectRatio="none" aria-hidden="true">
      <path
        fill={color}
        d="M0,3.3 0,61 257,61 257,3.3 238.4,15.5 225.3,18.6 213.8,12.5 199.9,0 182.2,15.5 161.8,18.6 134.3,12.5 112.8,0 94.3,15.5 72.1,18.6 56.9,0 36.6,15.5 22.7,18.6Z"
      />
    </svg>
  );
};

export default Peaks;
