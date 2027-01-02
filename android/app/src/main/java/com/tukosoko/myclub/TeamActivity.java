package com.tukosoko.myclub;

import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.net.Uri;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/**
 * Opens the chosen team's site full screen. Started from a team's home-screen entry (which names the team),
 * from a link to a team site, or from the picker.
 */
public class TeamActivity extends LauncherActivity {
    @Override
    protected Uri getLaunchingUrl() {
        Uri data = getIntent() != null ? getIntent().getData() : null;
        if (data != null && "https".equals(data.getScheme())) return data;
        String team = null;
        try {
            ActivityInfo ai = getPackageManager().getActivityInfo(getComponentName(), PackageManager.GET_META_DATA);
            if (ai.metaData != null) team = ai.metaData.getString("myclub.team");
        } catch (PackageManager.NameNotFoundException ignored) { }
        if (team == null) team = getSharedPreferences(PickActivity.PREFS, MODE_PRIVATE).getString(PickActivity.KEY, null);
        String site = PickActivity.siteFor(this, team);
        if (site == null) site = getResources().getStringArray(R.array.team_sites)[0];
        /* v tells the site which version is installed, so it can offer a newer one (the app comes from the club's server, not Play). */
        long v = 0;
        try { v = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (PackageManager.NameNotFoundException ignored) { }
        return Uri.parse(site + "/?source=myclub&v=" + v);
    }
}
