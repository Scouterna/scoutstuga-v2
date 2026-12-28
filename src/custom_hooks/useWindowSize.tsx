import useWindowDimensions from "./useWindowDimensions";

export enum WindowSize {
  extraSmall,
  small,
  medium,
  large,
}

const useWindowSize = () => {
  const { width } = useWindowDimensions();

  if (width > 1060) {
    return WindowSize.large;
  } else if (width > 700) {
    return WindowSize.medium;
  } else if (width > 600) {
    return WindowSize.small;
  } else {
    return WindowSize.extraSmall;
  }
};

export default useWindowSize;
